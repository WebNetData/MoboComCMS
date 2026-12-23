const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

const database = new URL(process.env.DATABASE_URL)
assert.match(database.pathname, /test|check/i, 'Use an isolated PostgreSQL database')
assert.notEqual(process.getuid?.(), 0, 'Run as a non-superuser without .env')
const db = new PrismaClient()
const stamp = 'personal-promo-' + Date.now()
const userIds = []
let ruleId, productId, planId, buyerId, viewer, priorStoreSetting, changedStoreSetting = false, failNotice = false
const advertisedAt = new Date(Date.now() - 2 * 60 * 60 * 1000)
const data = db.$extends({ query: {
  automationRule: { findMany: ({ args, query }) => query({ ...args, where: { ...args.where, id: ruleId } }) },
  cart: { findMany: ({ args, query }) => query({ ...args, where: { ...args.where, userId: buyerId } }) },
} })
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db: data },
  react: { ...require('react'), cache: fn => fn },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  '@/modules/automation/server/availability': { automationAvailable: async () => true, assertAutomationAvailable: async () => {} },
  '@/extensions/server/modules': { isModuleEnabled: async () => true, moduleGuard: async () => null },
  '@/extensions/server/runtime': { emitExtensionEvent: async () => {} },
  '@/modules/mail/server/mailer': { sendMail: async () => { throw Error('No outbound provider permitted') } },
  '@/modules/identity/server/access': { requireUser: async () => viewer },
})
const engine = load('src/modules/automation/server/engine.ts')
const issuerLoad = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  '@/modules/notifications/server/inbox': {
    async createInboxEvent(...args) {
      if (failNotice) throw Error('fixture inbox write failed')
      return load('src/modules/notifications/server/inbox.ts').createInboxEvent(...args)
    },
  },
})
const issuer = issuerLoad('src/modules/automation/server/personal-discounts.ts')
const { executeCheckout, previewStoreCheckout } = load('src/modules/checkout/server/checkout.ts')
const { POST: quote } = load('src/modules/promotions/server/http/promotions/quote/route.ts')
const { claimPromotion, promotionDiscount } = load('src/modules/promotions/server/promotions.ts')
const { counterPromotion } = load('src/modules/promotions/server/counter.ts')

async function main() {
  priorStoreSetting = await db.setting.findUnique({ where: { key: 'storeEnabled' } })
  await db.setting.upsert({ where: { key: 'storeEnabled' }, create: { key: 'storeEnabled', value: 'true' }, update: { value: 'true' } })
  changedStoreSetting = true
  for (const name of ['owner', 'other']) {
    const user = await db.user.create({ data: { email: stamp + '-' + name + '@example.invalid', passwordHash: '!', name } })
    userIds.push(user.id)
  }
  const [owner, other] = userIds
  buyerId = owner
  const item = await db.product.create({ data: {
    slug: stamp, name: stamp, kind: 'VIRTUAL', digitalMode: 'MANUAL', active: true, approval: 'APPROVED',
    price: 1000, priceMinor: 1000n, currency: 'IRT', stock: 10,
  } })
  productId = item.id
  await db.cart.create({ data: {
    token: stamp, userId: owner, updatedAt: advertisedAt,
    lines: { create: { productId, variantKey: 0, quantity: 1 } },
  } })
  const params = { percent: '10', days: '7', title: 'Fixture discount', text: 'Use {code}' }
  const rule = await engine.saveRule({
    name: stamp, enabled: true, trigger: 'cart.abandoned', wait: 1, cooldownHours: 24,
    conditions: [], logic: 'all', actions: [{ type: 'discount_user', params }],
  })
  ruleId = rule.id
  await Promise.all([engine.processAutomation(), engine.processAutomation()])
  const promotions = await db.promotion.findMany({ where: { recipientUserId: owner } })
  assert.equal(promotions.length, 1)
  const [code] = promotions
  assert.equal(code.maxUses, 1)
  const notices = await db.userNotification.findMany({ where: { kind: 'AUTOMATION', bodyFa: { contains: code.code } } })
  assert.deepEqual(notices.map(notice => notice.userId), [owner])

  const failureInput = { userId: owner, ruleId, subjectKey: 'fixture-rollback', actionIndex: 0, occurrence: 'after:0', params, facts: {} }
  failNotice = true
  await assert.rejects(issuer.issuePersonalDiscount(failureInput), /fixture inbox write failed/)
  assert.equal(await db.promotion.count({ where: { recipientUserId: owner } }), 1, 'failed inbox write rolls back code issuance')
  failNotice = false
  await Promise.all([issuer.issuePersonalDiscount(failureInput), issuer.issuePersonalDiscount(failureInput)])
  assert.equal(await db.promotion.count({ where: { recipientUserId: owner } }), 2, 'same occurrence issues only one code')

  const base = { productId, payWith: 'wallet', siteUrl: 'http://localhost', discountCode: code.code }
  const command = userId => ({ ...base, userId, idempotencyKey: randomUUID() })
  for (const userId of userIds) {
    await db.walletAccount.create({ data: { userId, currency: 'IRR', balanceMinor: 100_000n } })
  }
  assert.equal((await previewStoreCheckout(command(other))).code, 'PROMOTION_NOT_FOUND')
  assert.equal((await executeCheckout(command(other))).code, 'PROMOTION_NOT_FOUND')
  assert.equal(await db.order.count({ where: { userId: other } }), 0)
  assert.equal((await db.walletAccount.findUniqueOrThrow({ where: { userId_currency: { userId: other, currency: 'IRR' } } })).balanceMinor, 100_000n)
  const publicShape = { ...code, recipientUserId: null }
  assert.equal(promotionDiscount(publicShape, { userId: other, planId: null, amountMinor: 1000n, currency: 'IRT' }).ok, true)
  await assert.rejects(db.$transaction(tx => counterPromotion(tx, { userId: other, code: code.code, amountMinor: 1000n, currency: 'IRT' })),
    error => error.status === 404)
  assert.equal(await db.$transaction(tx => claimPromotion(tx, code, other)), false)
  viewer = { id: other }
  const plan = await db.plan.create({ data: { name: stamp, trafficGB: 5, days: 10, price: 1000, priceMinor: 1000n, currency: 'IRT' } })
  planId = plan.id
  const checkQuote = () => quote(new NextRequest('http://localhost/api/promotions/quote', {
    method: 'POST', body: JSON.stringify({ code: code.code, planId }),
  }))
  const gated = await checkQuote()
  assert.equal(gated.status, 404)
  viewer = { id: owner }
  const allowed = await checkQuote()
  assert.equal(allowed.status, 200)
  assert.equal((await allowed.json()).discount, 100)

  const accepted = await previewStoreCheckout(command(owner))
  assert.equal(accepted.ok, true, JSON.stringify(accepted))
  const outcome = await Promise.all([executeCheckout(command(owner)), executeCheckout(command(owner))])
  const successful = outcome.filter(result => result.ok)
  assert.equal(successful.length, 1, JSON.stringify(outcome))
  const paid = await db.order.findUniqueOrThrow({ where: { id: successful[0].data.orderId }, include: { invoice: true } })
  assert.equal(paid.totalMinor, 900n)
  assert.equal(paid.invoice.discountMinor, 100n)
  assert.deepEqual((await db.promotionRedemption.findMany({ where: { promotionId: code.id } })).map(redemption => [redemption.userId, redemption.status]), [[owner, 'USED']])
  assert.equal((await db.walletAccount.findUniqueOrThrow({ where: { userId_currency: { userId: owner, currency: 'IRR' } } })).balanceMinor, 91_000n)
  assert.equal(await db.walletTx.count({ where: { orderId: paid.id, type: 'PURCHASE' } }), 1)
  console.log('Personal promotion: atomic scan issuance and inbox, retry/concurrency, account ownership and single paid wallet redemption passed')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  const orders = (await db.order.findMany({ where: { userId: { in: userIds } }, select: { id: true } })).map(row => row.id)
  for (const model of ['fulfillmentJob', 'promotionRedemption', 'walletTx', 'payment', 'invoice', 'inventoryReservation', 'orderEvent', 'productDelivery', 'orderLine']) {
    await db[model].deleteMany({ where: { orderId: { in: orders } } })
  }
  const notices = await db.userNotification.findMany({ where: { userId: { in: userIds } }, select: { id: true } })
  await db.backgroundJob.deleteMany({ where: { dedupeKey: { in: notices.flatMap(({ id }) => ['sms', 'email', 'push'].map(channel => `notification:${id}:${channel}`)) } } })
  await db.userNotification.deleteMany({ where: { userId: { in: userIds } } })
  if (ruleId) await db.automationRule.deleteMany({ where: { id: ruleId, name: stamp } })
  if (productId) await db.stockMovement.deleteMany({ where: { productId } })
  await db.order.deleteMany({ where: { id: { in: orders } } })
  await db.cart.deleteMany({ where: { userId: { in: userIds } } })
  if (productId) await db.product.deleteMany({ where: { id: productId, slug: stamp } })
  if (planId) await db.plan.deleteMany({ where: { id: planId, name: stamp } })
  await db.walletAccount.deleteMany({ where: { userId: { in: userIds } } })
  await db.promotion.deleteMany({ where: { recipientUserId: { in: userIds } } })
  await db.user.deleteMany({ where: { id: { in: userIds } } })
  if (changedStoreSetting) {
    if (priorStoreSetting) await db.setting.update({ where: { key: 'storeEnabled' }, data: { value: priorStoreSetting.value } })
    else await db.setting.deleteMany({ where: { key: 'storeEnabled' } })
  }
  await db.$disconnect()
})
