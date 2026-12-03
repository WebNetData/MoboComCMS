const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test|check/i)
if (process.getuid) assert.notEqual(process.getuid(), 0)
const db = new PrismaClient()
const stamp = `alternative-${randomUUID()}`
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
})
const staff = load('src/app/api/admin/store/orders/[id]/services/route.ts')
const buyer = load('src/app/api/store/orders/[id]/services/route.ts')
const fulfillment = load('src/app/api/admin/store/orders/[id]/lines/[lineId]/route.ts')
const billing = load('src/modules/billing/server/billing.ts')
const { refundPaidInvoice } = load('src/modules/billing/server/order-closure.ts')
const { transitionOrder } = load('src/modules/store/server/orders.ts')
const { customerOrderActions } = load('src/modules/store/server/customer-actions.ts')
const { customerReturnInfo } = load('src/modules/store/server/returns.ts')

const userIds = []
let productId
const seconds = 1000
const details = { note: 'خدمت آزمایشی تکمیل شد', items: [] }

async function call(route, actor, orderId, body, { lineId, origin = 'http://localhost' } = {}) {
  const req = new NextRequest('http://localhost', {
    method: body ? 'POST' : 'GET',
    headers: { 'x-fixture-user': String(actor.id), 'content-type': 'application/json', ...(origin ? { origin } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const response = await route[req.method](req, { params: Promise.resolve({ id: String(orderId), ...(lineId ? { lineId: String(lineId) } : {}) }) })
  return { status: response.status, data: await response.json() }
}

async function person(name, admin = false) {
  const actor = await db.user.create({
    data: {
      email: `${stamp}-${name}@example.invalid`, passwordHash: 'synthetic-only', name,
      role: admin ? 'ADMIN' : 'CUSTOMER',
      totpEnabledAt: admin ? new Date() : null,
      smsAlerts: false, emailAlerts: false, pushAlerts: false,
    },
  })
  userIds.push(actor.id)
  return actor
}

async function paidOrder(customer, expert, deliveryMode = 'MANUAL') {
  const order = await db.order.create({
    data: {
      productId, userId: customer.id, assigneeId: expert.id, status: 'PENDING', totalAmount: 3000, totalMinor: 3000n, currency: 'IRT',
      lines: { create: { productId, name: 'خدمت اولیه', currency: 'IRT', totalMinor: 3000n, unitPriceMinor: 3000n, kind: 'VIRTUAL', deliveryMode } },
      productDelivery: { create: { status: 'PENDING' } },
    },
    include: { lines: true },
  })
  const invoice = await billing.createInvoiceForOrder({ orderId: order.id, userId: customer.id, subtotal: '3000', currency: 'IRT' })
  await pay(invoice.id, '3000')
  return { order, invoice: await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } }), line: order.lines[0] }
}

async function pay(invoiceId, amount) {
  const result = await db.$transaction(tx => billing.markInvoicePaid({ invoiceId, amount, provider: 'FIXTURE', providerTxnId: randomUUID() }, tx))
  assert.equal(result.ok, true)
}

function offer(title, total) {
  return { action: 'offer-alternative', title, total, expiresAt: new Date(Date.now() + 3600 * seconds).toISOString(), requestKey: randomUUID(), description: 'شرح و محدودهٔ خدمت جایگزین' }
}

function decision(choice, action = 'accept') {
  return { action: `${action}-alternative`, alternativeId: choice.id, version: choice.version }
}

async function propose(expert, order, input) {
  const response = await call(staff, expert, order.id, input)
  assert.equal(response.status, 200, JSON.stringify(response.data))
  return response.data.alternatives.options.find(row => row.title === input.title)
}

async function complete(expert, order, line, input = {}) {
  return call(fulfillment, expert, order.id, { version: 0, requestKey: randomUUID(), details, ...input }, { lineId: line.id })
}

async function main() {
  const [customer, outsider, expert, colleague] = await Promise.all([
    person('buyer'), person('outsider'), person('expert', true), person('colleague', true),
  ])
  const product = await db.product.create({ data: { slug: stamp, name: 'خدمت مجازی', kind: 'VIRTUAL', currency: 'IRT', price: 3000, priceMinor: 3000n } })
  productId = product.id
  const positive = await paidOrder(customer, expert)
  const { order, line, invoice } = positive
  const first = offer('گزینهٔ بیشتر', '3700')
  assert.equal((await call(staff, colleague, order.id, first)).status, 403)
  assert.equal((await call(staff, expert, order.id, first, { origin: '' })).status, 403)
  assert.equal((await call(staff, expert, order.id, { ...first, total: '3700.1' })).status, 400)
  const a = await propose(expert, order, first)
  assert.equal((await propose(expert, order, first)).id, a.id)
  assert.equal((await call(staff, expert, order.id, { ...first, total: '3701' })).status, 409)
  assert.equal((await call(buyer, outsider, order.id, decision(a))).status, 404)
  assert.equal((await complete(expert, order, line)).status, 409)
  const b = await propose(expert, order, offer('گزینهٔ بعدی', '3800'))
  assert.deepEqual((await customerOrderActions(customer.id, order.id)).get(order.id).find(row => row.kind === 'alternative'), { kind: 'alternative', count: 2 })
  const race = await Promise.all([a, b].map(choice => call(buyer, customer, order.id, decision(choice))))
  assert.deepEqual(race.map(row => row.status).sort(), [200, 409])
  const alternativeView = race.find(row => row.status === 200).data
  const chosen = alternativeView.alternatives.options.find(row => row.status === 'ACCEPTED')
  assert.equal(alternativeView.charges.length, 0)
  assert.equal(chosen.settlement, 'PAYMENT_REQUIRED')
  assert.equal(alternativeView.alternatives.options.filter(row => row.status === 'CANCELLED').length, 1)
  const charge = await db.orderServiceCharge.findFirstOrThrow({ where: { orderId: order.id }, include: { childOrder: { include: { invoice: true } } } })
  assert.equal(charge.childOrder.invoice.totalMinor, BigInt(chosen.difference))
  assert.equal((await customerOrderActions(customer.id, order.id)).get(order.id).some(row => row.kind === 'alternative-payment'), true)
  assert.equal((await complete(expert, order, line, { alternativeId: chosen.id })).status, 409)
  assert.equal((await customerReturnInfo(customer.id, order.id)).eligibility.cancel, false)
  assert.equal((await refundPaidInvoice(invoice, { totalMinor: 3000n, walletMinor: 0n, by: stamp, actorId: expert.id })).ok, false)
  await assert.rejects(transitionOrder({ orderId: order.id, to: 'CANCELLED', actorId: expert.id }), { code: 'SERVICE_ALTERNATIVE_BALANCE' })
  assert.equal((await db.productDelivery.findUniqueOrThrow({ where: { orderId: order.id } })).status, 'PENDING')
  assert.equal((await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).status, 'PAID')
  assert.equal(await db.payment.count({ where: { orderId: order.id, status: 'REFUNDED' } }), 0)

  const payment = { action: 'pay-alternative', alternativeId: chosen.id, version: chosen.version }
  const overpaid = await billing.markInvoicePaid({
    invoiceId: charge.childOrder.invoice.id, amount: String(BigInt(chosen.difference) + 1n), provider: 'FIXTURE',
  })
  assert.equal(overpaid.ok, false)
  assert.equal((await call(buyer, outsider, order.id, payment)).status, 404)
  assert.equal((await call(staff, expert, order.id, payment)).status, 403)
  assert.equal((await call(buyer, customer, order.id, payment)).status, 409)
  assert.equal((await db.invoice.findUniqueOrThrow({ where: { id: charge.childOrder.invoice.id } })).walletAppliedMinor, 0n)
  await db.walletAccount.upsert({
    where: { userId_currency: { userId: customer.id, currency: 'IRR' } },
    create: { userId: customer.id, currency: 'IRR', balanceMinor: 100000n }, update: { balanceMinor: 100000n },
  })
  for (let retry = 0; retry < 2; retry++) {
    const paid = await call(buyer, customer, order.id, payment)
    assert.equal(paid.status, 200, JSON.stringify(paid.data))
    assert.equal(paid.data.alternatives.options.find(row => row.id === chosen.id).settlement, 'PAID')
  }
  assert.equal(await db.walletTx.count({ where: { orderId: charge.childOrder.id, type: 'PURCHASE' } }), 1)
  await assert.rejects(transitionOrder({ orderId: order.id, to: 'DELIVERED', actorId: expert.id, digitalDelivery: 'fixture' }), /همان ردیف/)
  assert.equal((await complete(expert, order, line)).status, 409)
  assert.equal((await complete(expert, order, line, { alternativeId: chosen.id + 100 })).status, 409)
  const receipt = await complete(expert, order, line, { alternativeId: chosen.id })
  assert.equal(receipt.status, 200, JSON.stringify(receipt.data))
  assert.deepEqual(receipt.data.line.alternative, { id: chosen.id, title: chosen.title })
  assert.equal(receipt.data.line.name, line.name)
  assert.deepEqual(await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } }), invoice)
  assert.equal((await db.orderLine.findUniqueOrThrow({ where: { id: line.id } })).totalMinor, 3000n)
  const childInvoice = await db.invoice.findUniqueOrThrow({ where: { id: charge.childOrder.invoice.id } })
  const beforeRefund = await db.walletAccount.findUniqueOrThrow({ where: { userId_currency: { userId: customer.id, currency: 'IRR' } } })
  const refunded = await refundPaidInvoice(childInvoice, {
    totalMinor: childInvoice.totalMinor, walletMinor: childInvoice.walletAppliedMinor, by: stamp, actorId: expert.id,
  })
  assert.equal(refunded.ok, true)
  const afterRefund = await db.walletAccount.findUniqueOrThrow({ where: { userId_currency: { userId: customer.id, currency: 'IRR' } } })
  assert.equal(afterRefund.balanceMinor - beforeRefund.balanceMinor, childInvoice.totalMinor * 10n)

  const cheaper = await paidOrder(customer, expert)
  const low = await propose(expert, cheaper.order, offer('خدمت ارزان‌تر', '2400'))
  for (let attempt = 0; attempt < 2; attempt++) {
    const accepted = await call(buyer, customer, cheaper.order.id, decision(low))
    assert.equal(accepted.status, 200, JSON.stringify(accepted.data))
    assert.equal(accepted.data.alternatives.options[0].settlement, 'WALLET_CREDIT')
  }
  const credits = await db.payment.findMany({ where: { orderId: cheaper.order.id, status: 'REFUNDED' } })
  assert.equal(credits.length, 1)
  assert.equal(credits[0].amountMinor, -600n)
  const wallet = await db.walletTx.findMany({ where: { orderId: cheaper.order.id, type: 'REFUND', userId: customer.id } })
  assert.equal(wallet.length, 1)
  assert.equal(wallet[0].amountMinor, 6000n)
  assert.equal((await customerReturnInfo(customer.id, cheaper.order.id)).cancelRefund, 2400)
  assert.deepEqual(await db.invoice.findUniqueOrThrow({ where: { id: cheaper.invoice.id } }), cheaper.invoice)
  assert.equal((await complete(expert, cheaper.order, cheaper.line, { alternativeId: low.id })).status, 200)

  const equal = await paidOrder(customer, expert)
  const same = await propose(expert, equal.order, offer('خدمت هم‌قیمت', '3000'))
  const selected = await call(buyer, customer, equal.order.id, decision(same))
  assert.equal(selected.status, 200, JSON.stringify(selected.data))
  assert.equal(selected.data.alternatives.options[0].settlement, 'NONE')
  assert.equal(await db.orderServiceCharge.count({ where: { orderId: equal.order.id } }), 0)
  assert.equal(await db.walletTx.count({ where: { orderId: equal.order.id } }), 0)
  await assert.rejects(db.$executeRaw`UPDATE "StoreOrderAlternative" SET "totalMinor"=3001 WHERE id=${same.id}`)

  const back = await paidOrder(customer, expert)
  const abandon = await propose(expert, back.order, offer('گزینهٔ قابل انصراف', '3500'))
  assert.equal((await call(buyer, customer, back.order.id, decision(abandon))).status, 200)
  const secondCharge = await db.orderServiceCharge.findFirstOrThrow({ where: { orderId: back.order.id }, include: { childOrder: { include: { invoice: true } } } })
  assert.equal((await billing.voidOpenInvoice(secondCharge.childOrder.invoice.id)).voided, true)
  const before = (await call(staff, expert, back.order.id)).data.alternatives.options[0]
  assert.equal(before.settlement, 'CLOSED')
  assert.equal((await call(staff, expert, back.order.id, decision(before, 'cancel'))).status, 200)
  assert.equal((await complete(expert, back.order, back.line)).status, 200)

  const files = await paidOrder(customer, expert, 'FILES')
  assert.equal((await call(staff, expert, files.order.id, offer('نامجاز', '3000'))).status, 409)
  console.log('store-order-alternatives: consent race, separate exact payment, one wallet credit, immutable history, canonical delivery, refund guards and void recovery verified')
}

async function cleanup() {
  const orders = (await db.order.findMany({ where: { userId: { in: userIds } }, select: { id: true } })).map(row => row.id)
  const notices = await db.userNotification.findMany({ where: { userId: { in: userIds } }, select: { id: true } })
  await db.backgroundJob.deleteMany({ where: { dedupeKey: { in: notices.flatMap(row => ['sms', 'email', 'push'].map(channel => `notification:${row.id}:${channel}`)) } } })
  await db.userNotification.deleteMany({ where: { userId: { in: userIds } } })
  await db.storeOrderAlternative.deleteMany({ where: { orderId: { in: orders } } })
  await db.orderServiceCharge.deleteMany({ where: { orderId: { in: orders } } })
  await db.ticketMessage.deleteMany({ where: { ticket: { orderId: { in: orders } } } })
  await db.ticket.deleteMany({ where: { orderId: { in: orders } } })
  await db.walletTx.deleteMany({ where: { orderId: { in: orders } } })
  await db.walletAccount.deleteMany({ where: { userId: { in: userIds } } })
  await db.payment.deleteMany({ where: { orderId: { in: orders } } })
  await db.invoice.deleteMany({ where: { orderId: { in: orders } } })
  await db.orderEvent.deleteMany({ where: { orderId: { in: orders } } })
  await db.order.deleteMany({ where: { id: { in: orders } } })
  if (productId) await db.product.delete({ where: { id: productId } })
  await db.auditLog.deleteMany({ where: { actorUserId: { in: userIds } } })
  await db.user.deleteMany({ where: { id: { in: userIds } } })
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try { await cleanup() } catch (error) { console.error('fixture cleanup', error); process.exitCode = 1 }
  finally { await db.$disconnect() }
})
