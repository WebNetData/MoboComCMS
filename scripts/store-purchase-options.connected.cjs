const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const source = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const load = source({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: fn => fn },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  '@/extensions/server/modules': { isModuleEnabled: async () => true, moduleGuard: async () => null },
  '@/extensions/server/runtime': { emitExtensionEvent: async () => {} },
})
const { executeCheckout, previewStoreCheckout } = load('src/modules/checkout/server/checkout.ts')
const { markInvoicePaid, voidOpenInvoice } = load('src/modules/billing/server/billing.ts')
const { settleInvoiceManually } = load('src/modules/billing/server/settle.ts')
const { resolveExpressDeadline } = load('src/modules/store/server/express-service.ts')
const { initializeExpertWork } = load('src/modules/store/server/expert-operations.ts')
const { storeDepositSummary } = load('src/modules/store/server/deposit-plan.ts')
const { refundPaidInvoice } = load('src/modules/billing/server/order-closure.ts')
const { customerReturnInfo } = load('src/modules/store/server/returns.ts')
const stamp = 'purchase-options-' + randomUUID()
const siteUrl = 'http://localhost:3000'
const people = []
let product, gateway, policy

async function quote(command) {
  const result = await previewStoreCheckout(command)
  assert.equal(result.ok, true, JSON.stringify(result))
  return result.data
}

async function user(name, role = 'CUSTOMER') {
  const actor = await db.user.create({ data: {
    name, role, email: `${stamp}-${name}@example.invalid`, passwordHash: 'synthetic-only',
    smsAlerts: false, emailAlerts: false, pushAlerts: false,
  } })
  people.push(actor.id)
  return actor
}

async function main() {
  const buyer = await user('buyer')
  const other = await user('other')
  const expert = await user('expert', 'ADMIN')
  await db.walletAccount.createMany({ data: [buyer, other].map(actor => ({ userId: actor.id, currency: 'IRR', balanceMinor: 500000n })) })
  product = await db.product.create({ data: {
    slug: stamp, name: 'خدمت آزمایشی', kind: 'VIRTUAL', digitalMode: 'MANUAL', stock: -1,
    active: true, approval: 'APPROVED', pricingMode: 'FIXED', currency: 'IRT', price: 5000, priceMinor: 5000n, storeDepositBps: 2500,
  } })
  gateway = await db.gateway.create({ data: {
    provider: 'MANUAL', name: stamp, active: true, fiat: 'IRT', instructions: 'پرداخت آزمایشی',
  } })
  const settingKey = 'store.expert-operations.v1'
  policy = await db.setting.findUnique({ where: { key: settingKey } })
  const value = JSON.stringify({ templates: [{ productId: product.id, steps: [{ key: 'start', label: 'شروع', skill: stamp }], express: {
    startWithinMinutes: 25, surchargeMinor: '1000', requirements: 'آماده‌کردن اطلاعات سفارش', currency: 'IRT',
  } }] })
  await db.setting.upsert({ where: { key: settingKey }, create: { key: settingKey, value }, update: { value } })
  await db.storeExpertProfile.create({ data: {
    userId: expert.id, presence: 'AVAILABLE', availableUntil: new Date(Date.now() + 3600000), capacity: 1, skills: JSON.stringify([stamp]),
  } })
  const make = (userId, storeOption) => ({ userId, productId: product.id, siteUrl, idempotencyKey: randomUUID(), storeOption })
  const standard = await quote(make(buyer.id))
  assert.equal(standard.express.surchargeMinor, '1000')
  assert.equal(standard.deposit.depositMinor, '1250')
  assert.equal(standard.deposit.balanceMinor, '3750')
  assert.equal(await db.order.count({ where: { userId: buyer.id } }), 0)

  const depositCommand = make(buyer.id, 'DEPOSIT')
  const depositQuote = await quote(depositCommand)
  assert.equal(depositQuote.amountDue, 3750)
  assert.equal((await executeCheckout(depositCommand)).code, 'REVIEW_REQUIRED')
  assert.equal((await executeCheckout({ ...depositCommand, expectedReview: standard.fingerprint })).code, 'REVIEW_CHANGED')
  const deposit = await executeCheckout({ ...depositCommand, expectedReview: depositQuote.fingerprint })
  assert.equal(deposit.ok, true, JSON.stringify(deposit))
  const depositOrder = deposit.data.orderId
  const depositInvoice = deposit.data.invoiceId
  const replay = await executeCheckout({ ...depositCommand, expectedReview: depositQuote.fingerprint })
  assert.equal(replay.data.orderId, depositOrder)
  assert.equal(await db.walletTx.count({ where: { orderId: depositOrder, type: 'PURCHASE' } }), 1)
  assert.equal(await db.productDelivery.count({ where: { orderId: depositOrder } }), 0)
  assert.equal((await storeDepositSummary(depositOrder, buyer.id)).status, 'AWAITING_BALANCE')
  assert.equal(await storeDepositSummary(depositOrder, other.id), null)
  for (const wrong of ['3749', '3751']) {
    const result = await markInvoicePaid({ invoiceId: depositInvoice, amount: wrong, provider: 'MANUAL' })
    assert.equal(result.ok, false)
  }
  assert.equal(await db.payment.count({ where: { invoiceId: depositInvoice } }), 0)
  const settled = await settleInvoiceManually({ invoiceId: depositInvoice, amount: '3750', raw: { source: 'fixture' } })
  assert.equal(settled.ok, true, JSON.stringify(settled))
  assert.equal((await storeDepositSummary(depositOrder, buyer.id)).status, 'PAID')
  assert.equal(await db.productDelivery.count({ where: { orderId: depositOrder } }), 1)

  const abandoned = make(buyer.id, 'DEPOSIT')
  const abandonedQuote = await quote(abandoned)
  const unpaid = await executeCheckout({ ...abandoned, expectedReview: abandonedQuote.fingerprint })
  assert.equal(unpaid.ok, true, JSON.stringify(unpaid))
  assert.equal((await voidOpenInvoice(unpaid.data.invoiceId)).voided, true)
  assert.equal(await db.walletTx.count({ where: { orderId: unpaid.data.orderId, type: 'REFUND' } }), 1)
  assert.equal(await db.storeOrderDeposit.count({ where: { orderId: unpaid.data.orderId } }), 1)

  const racing = make(buyer.id, 'DEPOSIT')
  const racingQuote = await quote(racing)
  const waiting = await executeCheckout({ ...racing, expectedReview: racingQuote.fingerprint })
  assert.equal(waiting.ok, true, JSON.stringify(waiting))
  const balanceId = waiting.data.invoiceId
  const [collected, closed] = await Promise.all([
    markInvoicePaid({ invoiceId: balanceId, amount: '3750', provider: 'MANUAL' }),
    voidOpenInvoice(balanceId),
  ])
  assert.notEqual(collected.ok, closed.voided)
  const racingInvoice = await db.invoice.findUniqueOrThrow({ where: { id: balanceId } })
  assert.equal(racingInvoice.status, collected.ok ? 'PAID' : 'VOID')
  assert.equal(await db.walletTx.count({ where: { orderId: waiting.data.orderId, type: 'REFUND' } }), collected.ok ? 0 : 1)

  const expressCommands = [make(buyer.id, 'EXPRESS'), make(other.id, 'EXPRESS')]
  const expressQuotes = await Promise.all(expressCommands.map(quote))
  assert.equal(expressQuotes[0].total, 6000)
  const outcomes = await Promise.all(expressCommands.map((command, i) => executeCheckout({ ...command, expectedReview: expressQuotes[i].fingerprint })))
  assert.equal(outcomes.filter(result => result.ok).length, 1, JSON.stringify(outcomes))
  const win = outcomes.find(result => result.ok).data
  const order = await db.order.findUniqueOrThrow({ where: { id: win.orderId }, include: { invoice: true, expressSlot: true } })
  assert.equal(order.assigneeId, expert.id)
  assert.equal(order.totalMinor, 6000n)
  assert.equal(order.expressSlot.deadlineAt - order.invoice.paidAt, 25 * 60_000)
  await db.loyaltyAccount.create({ data: { userId: order.userId, balance: 60, lifetime: 60 } })
  await db.loyaltyEntry.create({ data: { userId: order.userId, orderId: order.id, points: 60, kind: 'EARN_ORDER', idempotencyKey: `order:${order.id}` } })
  assert.equal(await resolveExpressDeadline(order.id, new Date(order.expressSlot.deadlineAt.getTime() - 1)), false)
  const due = await Promise.all([resolveExpressDeadline(order.id, order.expressSlot.deadlineAt), resolveExpressDeadline(order.id, order.expressSlot.deadlineAt)])
  assert.deepEqual(due.sort(), [false, true])
  assert.equal(await db.payment.count({ where: { orderId: order.id, status: 'REFUNDED', amountMinor: -1000n } }), 1)
  assert.equal(await db.walletTx.count({ where: { orderId: order.id, type: 'REFUND' } }), 1)
  assert.equal((await db.loyaltyAccount.findUniqueOrThrow({ where: { userId: order.userId } })).balance, 50)
  const refund = await refundPaidInvoice(order.invoice, { totalMinor: 6000n, walletMinor: 6000n, by: 'fixture', actorId: expert.id })
  assert.equal(refund.ok, false)
  const info = await customerReturnInfo(order.userId, order.id)
  assert.equal(info.cancelRefund, 5000)
  await db.storeExpertProfile.update({ where: { userId: expert.id }, data: { capacity: 2 } })
  const timely = make(other.id, 'EXPRESS')
  const timelyQuote = await quote(timely)
  const timelyResult = await executeCheckout({ ...timely, expectedReview: timelyQuote.fingerprint })
  assert.equal(timelyResult.ok, true, JSON.stringify(timelyResult))
  const timelyOrder = timelyResult.data.orderId
  await initializeExpertWork({ orderId: timelyOrder, actorId: expert.id, scope: { actorId: expert.id, manager: true } })
  const slot = await db.storeExpressSlot.findUniqueOrThrow({ where: { orderId: timelyOrder } })
  assert.equal(await resolveExpressDeadline(timelyOrder, slot.deadlineAt), false)
  assert.equal(await db.payment.count({ where: { orderId: timelyOrder, status: 'REFUNDED' } }), 0)
  console.log('store purchase options: exact deposit, settlement-vs-void, express race, timely start and one deadline refund passed')
}

async function cleanup() {
  if (!people.length) return
  const ids = (await db.order.findMany({ where: { userId: { in: people } }, select: { id: true } })).map(row => row.id)
  await db.storeOrderDeposit.deleteMany({ where: { orderId: { in: ids } } })
  await db.walletTx.deleteMany({ where: { userId: { in: people } } })
  await db.payment.deleteMany({ where: { orderId: { in: ids } } })
  await db.invoice.deleteMany({ where: { orderId: { in: ids } } })
  await db.fulfillmentJob.deleteMany({ where: { orderId: { in: ids } } })
  await db.loyaltyEntry.deleteMany({ where: { orderId: { in: ids } } })
  await db.loyaltyAccount.deleteMany({ where: { userId: { in: people } } })
  await db.inventoryReservation.deleteMany({ where: { orderId: { in: ids } } })
  await db.order.deleteMany({ where: { id: { in: ids } } })
  await db.storeExpertProfile.deleteMany({ where: { userId: { in: people } } })
  await db.walletAccount.deleteMany({ where: { userId: { in: people } } })
  await db.userNotification.deleteMany({ where: { userId: { in: people } } })
  await db.user.deleteMany({ where: { id: { in: people } } })
  if (product) await db.product.delete({ where: { id: product.id } })
  if (gateway) await db.gateway.delete({ where: { id: gateway.id } })
  const key = 'store.expert-operations.v1'
  if (policy) await db.setting.update({ where: { key }, data: { value: policy.value } })
  else await db.setting.deleteMany({ where: { key } })
}

main().catch(error => { console.error(error); process.exitCode = 1 })
  .finally(async () => { try { await cleanup() } finally { await db.$disconnect() } })
