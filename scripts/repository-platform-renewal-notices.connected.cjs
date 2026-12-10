const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PrismaClient } = require('@prisma/client')
const { commerceFixture } = require('./repository-platform-commerce.fixture.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /^\/mobocom_checkout_db_[a-f0-9]+$/)
assert.equal(process.getuid(), 1000)
assert(!fs.existsSync('.env'))
const db = new PrismaClient()
const fixture = commerceFixture(db)
const checkout = fixture.load('src/modules/repository/server/http/platform.ts')
const wallet = fixture.load('src/modules/wallet/server/wallet.ts')
const settings = fixture.load('src/modules/repository/server/platform-commerce/settings.ts')
const { runPlatformRenewalNotices } = fixture.load('src/modules/repository/server/platform-renewal-notices.ts')
const DAY = 86_400_000
const stamp = `owned-renewal-${Date.now()}`

async function set(key, data) {
  const value = JSON.stringify(data)
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
}

let ip = 0
async function paid(user, command) {
  const response = await checkout.POST(await fixture.request(user, command, { ip: `127.0.3.${++ip}` }))
  const body = await response.json()
  assert.equal(response.status, 200, body.error)
  return body.receipt
}

async function main() {
  assert.equal((await db.$queryRaw`SELECT rolsuper FROM pg_roles WHERE rolname=current_user`)[0].rolsuper, false)
  await set('repository.vendor.v1', { enabled: true })
  await set('extension.repository.state.v1', { enabled: true, settings: {} })
  const pricing = (await settings.readPlatformPricing()).pricing
  await set(settings.PLATFORM_PRICING_KEY, { ...pricing, enabled: true })
  const { version } = await settings.readPlatformPricing()
  const cohort = []
  for (const label of ['expired', 'renewed', 'muted', 'restricted', 'revoked']) {
    const user = await db.user.create({ data: { email: `${stamp}-${label}@example.invalid`, passwordHash: 'synthetic', role: 'USER' } })
    const credit = await wallet.moveWallet({ userId: user.id, currency: 'IRT', amount: '16000000', type: 'ADMIN_CREDIT', idempotencyKey: `${stamp}-${label}` })
    assert(credit.ok)
    const receipt = await paid(user, { operation: 'BUY', months: 1, quoteHash: version, requestId: `${stamp}-${label}-buy` })
    cohort.push({ user, receipt })
  }
  const [expires, renews, muted, restricted, revoked] = cohort
  const ids = cohort.map(entry => entry.user.id)
  await db.user.update({ where: { id: muted.user.id }, data: { subscriptionAlerts: false } })
  await db.user.update({ where: { id: restricted.user.id }, data: { status: 'BANNED' } })
  await db.repoLicense.updateMany({ where: { id: revoked.receipt.licenseId, status: 'ACTIVE' }, data: { status: 'REVOKED' } })
  const notices = () => db.userNotification.findMany({ where: { userId: { in: ids }, kind: { startsWith: 'REPOSITORY_PLATFORM_' } }, orderBy: { id: 'asc' } })
  const lastCutoff = Math.max(...cohort.map(entry => Date.parse(entry.receipt.entitlementUntil)))
  const warning = new Date(lastCutoff - 6.5 * DAY)

  const financialBefore = await db.walletTx.count({ where: { userId: { in: ids } } })
  await runPlatformRenewalNotices(new Date(warning.getTime() - DAY))
  assert.equal((await notices()).length, 0)
  await set('extension.repository.state.v1', { enabled: false, settings: {} })
  assert.equal((await runPlatformRenewalNotices(warning)).checked, 0)
  assert.equal((await notices()).length, 0)
  await set('extension.repository.state.v1', { enabled: true, settings: {} })
  await set(settings.PLATFORM_PRICING_KEY, { ...pricing, enabled: false })
  const parallel = await Promise.allSettled([runPlatformRenewalNotices(warning), runPlatformRenewalNotices(warning)])
  assert(parallel.some(result => result.status === 'fulfilled'))
  await runPlatformRenewalNotices(warning)
  const warnings = await notices()
  assert.deepEqual(warnings.map(row => row.userId), [expires.user.id, renews.user.id])
  assert(warnings.every(row => row.kind === 'REPOSITORY_PLATFORM_EXPIRING' && row.href === '/dashboard/licenses' && row.deliveryChannels === '-'))
  assert.equal(await db.walletTx.count({ where: { userId: { in: ids } } }), financialBefore)

  await set(settings.PLATFORM_PRICING_KEY, { ...pricing, enabled: true })
  await paid(renews.user, {
    operation: 'RENEW', months: 1, licenseId: renews.receipt.licenseId,
    expectedUntil: renews.receipt.entitlementUntil, quoteHash: version, requestId: `${stamp}-renew`,
  })
  await runPlatformRenewalNotices(new Date(lastCutoff + 1000))
  const history = await notices()
  assert.equal(history.length, 3)
  assert.equal(history.at(-1).kind, 'REPOSITORY_PLATFORM_EXPIRED')
  assert.equal(history.at(-1).userId, expires.user.id)
  assert.equal(await db.walletTx.count({ where: { userId: { in: ids } } }), financialBefore + 1)
  assert.equal(await db.backgroundJob.count({ where: { OR: history.map(row => ({ dedupeKey: { startsWith: `notification:${row.id}:` } })) } }), 0)
  console.log('PASS paid platform warnings and expiry, opt-out and standing, sale independent, no duplicate, renewed cutoff, no outbound delivery or wallet writes')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
