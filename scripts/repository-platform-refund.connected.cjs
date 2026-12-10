const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PrismaClient } = require('@prisma/client')
const { commerceFixture } = require('./repository-platform-commerce.fixture.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /^\/mobocom_checkout_db_[a-f0-9]+$/)
assert.equal(process.getuid(), 1000)
assert(!fs.existsSync('.env'))
const db = new PrismaClient()
const fixture = commerceFixture(db)
const platform = fixture.load('src/modules/repository/server/http/platform.ts')
const adminApi = fixture.load('src/modules/repository/server/http/admin.ts')
const publicApi = fixture.load('src/modules/repository/server/http/public.ts')
const wallet = fixture.load('src/modules/wallet/server/wallet.ts')
const settings = fixture.load('src/modules/repository/server/platform-commerce/settings.ts')
const stamp = `owned-platform-refund-${Date.now()}`

async function set(key, data) {
  const value = JSON.stringify(data)
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
}

const createUser = (name, data = {}) => db.user.create({ data: {
  email: `${stamp}-${name}@example.invalid`, passwordHash: 'synthetic', role: 'USER', ...data,
} })
const createTicket = user => db.ticket.create({ data: {
  userId: user.id, subject: 'درخواست لغو آزمایشی', messages: { create: { userId: user.id, body: 'لطفاً خرید استفاده‌نشده را لغو کنید.' } },
} })
let ip = 0
async function purchase(user, quoteHash, label) {
  const credit = await wallet.moveWallet({ userId: user.id, currency: 'IRT', amount: '16000000', type: 'ADMIN_CREDIT', idempotencyKey: `${stamp}-${label}-credit` })
  assert(credit.ok)
  const command = { operation: 'BUY', months: 1, quoteHash, requestId: `${stamp}-${label}` }
  const result = await platform.POST(await fixture.request(user, command, { ip: `127.0.4.${++ip}` }))
  assert.equal(result.status, 200)
  return (await result.json()).receipt
}

async function main() {
  assert.equal((await db.$queryRaw`SELECT rolsuper FROM pg_roles WHERE rolname=current_user`)[0].rolsuper, false)
  await set('repository.vendor.v1', { enabled: true })
  await set('extension.repository.state.v1', { enabled: true, settings: {} })
  await set('security.policy.v1', { requireAdmin2fa: false })
  const pricing = (await settings.readPlatformPricing()).pricing
  await set(settings.PLATFORM_PRICING_KEY, { ...pricing, enabled: true })
  const { version } = await settings.readPlatformPricing()
  const role = await db.role.create({ data: { name: `${stamp}-both`, permissions: 'repository.manage,finance.manage' } })
  const repoRole = await db.role.create({ data: { name: `${stamp}-repo`, permissions: 'repository.manage' } })
  const operator = await createUser('operator', { role: 'ADMIN', roleId: role.id })
  const repoOnly = await createUser('repo-only', { role: 'ADMIN', roleId: repoRole.id })
  const buyer = await createUser('buyer')
  const used = await createUser('used')
  const receipt = await purchase(buyer, version, 'unused')
  const usedReceipt = await purchase(used, version, 'used')
  const ticket = await createTicket(buyer)
  const foreignTicket = await createTicket(used)
  const refundTx = () => db.walletTx.findUnique({ where: { idempotencyKey: `repo:platform-refund:${receipt.licenseId}` } })

  async function review(who, id, ticketId, expected = 200) {
    const response = await adminApi.GET(await fixture.request(who, undefined, { query: `?view=platform-refund&receiptId=${id}&ticketId=${ticketId}` }))
    assert.equal(response.status, expected)
    if (expected !== 200) return null
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    return (await response.json()).review
  }
  const execute = async (value, { who = operator, ...options } = {}) => adminApi.POST(await fixture.request(who, {
    op: 'platform.refund', receiptId: receipt.id, ticketId: ticket.id, evidence: value, confirmed: true,
  }, options))

  await review(repoOnly, receipt.id, ticket.id, 403)
  await review(operator, receipt.id, foreignTicket.id, 404)
  const owned = await publicApi.GET_mine(await fixture.request(used))
  const key = (await owned.json()).licenses.find(license => license.id === usedReceipt.licenseId).key
  const activation = await publicApi.POST_license(await fixture.request(used, { key, slug: 'mobocom-core-magazine', site: 'used.example.invalid' }), 'activate')
  assert.equal(activation.status, 200)
  await db.repoActivation.updateMany({ where: { licenseId: usedReceipt.licenseId, active: true }, data: { active: false } })
  assert.equal((await review(operator, usedReceipt.id, foreignTicket.id)).state, 'REVIEW_REQUIRED')

  await set(settings.PLATFORM_PRICING_KEY, { ...pricing, enabled: false })
  const firstReview = await review(operator, receipt.id, ticket.id)
  assert.equal(firstReview.state, 'ELIGIBLE')
  assert.equal(firstReview.amountToman, '8000000')
  assert.equal((await execute(firstReview.evidence, { origin: null })).status, 403)
  assert.equal((await execute(firstReview.evidence, { who: repoOnly })).status, 403)
  await db.ticket.updateMany({ where: { id: ticket.id, status: 'OPEN' }, data: { status: 'PENDING' } })
  assert.equal((await execute(firstReview.evidence)).status, 409)
  const currentReview = await review(operator, receipt.id, ticket.id)
  fixture.setAuditFault(true)
  try { await assert.rejects(() => execute(currentReview.evidence), /owned audit failure/) }
  finally { fixture.setAuditFault(false) }
  assert.equal(await refundTx(), null)
  assert.equal((await db.repoLicense.findUniqueOrThrow({ where: { id: receipt.licenseId } })).status, 'ACTIVE')
  const original = await db.repoPlatformPurchase.findUniqueOrThrow({ where: { id: receipt.id } })
  const originalDebit = await db.walletTx.findUniqueOrThrow({ where: { id: original.walletTxId } })

  const responses = await Promise.all([execute(currentReview.evidence), execute(currentReview.evidence)])
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409])
  const credit = await refundTx()
  assert.equal(credit.userId, buyer.id)
  assert.equal(credit.currency, 'IRR')
  assert.equal(credit.amountMinor, 80000000n)
  assert.equal(credit.type, 'REFUND')
  assert.equal((await review(operator, receipt.id, ticket.id)).refundWalletTxId, credit.id)
  const refunded = await db.repoLicense.findUniqueOrThrow({ where: { id: receipt.licenseId } })
  assert.equal(refunded.status, 'REVOKED')
  assert(refunded.hostedRefundedAt instanceof Date)
  assert.deepEqual(await db.repoPlatformPurchase.findUniqueOrThrow({ where: { id: receipt.id } }), original)
  assert.deepEqual(await db.walletTx.findUniqueOrThrow({ where: { id: original.walletTxId } }), originalDebit)
  assert.equal(await db.auditLog.count({ where: { action: 'repository.license.platform.refund', targetId: String(receipt.licenseId) } }), 1)
  const reopen = await adminApi.POST(await fixture.request(operator, { op: 'license.status', status: 'ACTIVE', id: receipt.licenseId }))
  assert.equal(reopen.status, 409)
  await assert.rejects(() => db.repoLicense.updateMany({ where: { id: receipt.licenseId, status: 'REVOKED' }, data: { status: 'ACTIVE' } }), /RepoLicense_hosted_refund_revoked/)
  console.log('PASS unused paid refund: ownership, dual authority, real activation denial, stale review, Audit rollback, replay, exact credit and database reactivation guard')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
