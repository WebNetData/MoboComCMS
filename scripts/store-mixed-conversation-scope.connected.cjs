const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const sourceLoader = require('./connected-source-loader.cjs')

const database = new URL(process.env.DATABASE_URL)
assert.match(database.protocol, /^postgres(?:ql)?:$/)
assert.match(database.pathname, /mobocom_pay_test_/i, 'must use a disposable connected PostgreSQL database')
if (process.getuid) assert.notEqual(process.getuid(), 0, 'must run as a non-root database user')

const db = new PrismaClient()
const stamp = `mixed-scope-${randomUUID()}`
const ids = { users: [], products: [], orders: [] }
const load = sourceLoader({ '@/platform/database/prisma': { db } })
const { EXPERT_ASSIGNMENT_SCOPE, ORDER_CONVERSATION_SCOPE } = load('src/modules/store/server/order-conversation/scope.ts')
const { assignOrder } = load('src/modules/store/server/order-work.ts')

async function main() {
  const buyer = await db.user.create({ data: { email: `${stamp}-buyer@example.invalid`, passwordHash: 'synthetic-only', role: 'CUSTOMER', status: 'ACTIVE' } }); ids.users.push(buyer.id)
  const worker = await db.user.create({ data: { email: `${stamp}-worker@example.invalid`, passwordHash: 'synthetic-only', role: 'ADMIN', status: 'ACTIVE' } }); ids.users.push(worker.id)
  const physical = await db.product.create({ data: { slug: `${stamp}-physical`, name: 'Synthetic physical', kind: 'PHYSICAL', price: 2500, priceMinor: 2500n } }); ids.products.push(physical.id)
  const manual = await db.product.create({ data: { slug: `${stamp}-manual`, name: 'Synthetic manual', kind: 'VIRTUAL', digitalMode: 'MANUAL', price: 2500, priceMinor: 2500n } }); ids.products.push(manual.id)
  const order = await db.order.create({ data: { userId: buyer.id, productId: physical.id, assigneeId: worker.id, status: 'PAID', totalAmount: 5000, totalMinor: 5000n, currency: 'IRT', productDelivery: { create: { status: 'DELIVERED' } }, invoice: { create: { number: `${stamp}-invoice`, userId: buyer.id, status: 'PAID', total: 5000, totalMinor: 5000n, currency: 'IRT', kind: 'BILLING', paidAt: new Date() } } } }); ids.orders.push(order.id)
  const lines = await Promise.all([
    db.orderLine.create({ data: { orderId: order.id, line: 0, productId: physical.id, name: 'Synthetic physical', kind: 'PHYSICAL', deliveryMode: 'PHYSICAL', quantity: 1, unitPriceMinor: 2500n, totalMinor: 2500n, currency: 'IRT' } }),
    db.orderLine.create({ data: { orderId: order.id, line: 1, productId: manual.id, name: 'Synthetic manual', kind: 'VIRTUAL', deliveryMode: 'MANUAL', quantity: 1, unitPriceMinor: 2500n, totalMinor: 2500n, currency: 'IRT' } }),
  ])
  assert.ok(await db.order.findFirst({ where: { id: order.id, userId: buyer.id, status: 'PAID', ...ORDER_CONVERSATION_SCOPE } }), 'mixed order conversation is buyer-scoped and eligible')
  assert.ok(await db.order.findFirst({ where: { id: order.id, status: 'PAID', ...EXPERT_ASSIGNMENT_SCOPE } }), 'mixed manual line remains assignable after physical parent delivery')
  await assignOrder(order.id, null, { actorId: worker.id, manager: true })
  await assignOrder(order.id, worker.id, { actorId: worker.id, manager: false })
  assert.equal((await db.order.findUniqueOrThrow({ where: { id: order.id } })).assigneeId, worker.id, 'ordinary Admin assignment/take command remains usable after physical delivery')
  await db.productDelivery.update({ where: { orderId: order.id }, data: { status: 'RETURNED' } })
  assert.equal(await db.order.count({ where: { id: order.id, status: 'PAID', ...EXPERT_ASSIGNMENT_SCOPE } }), 0, 'returned parent is closed')
  await db.productDelivery.update({ where: { orderId: order.id }, data: { status: 'DELIVERED' } })
  await db.orderLineDelivery.create({ data: { orderId: order.id, lineId: lines[1].id, completionKey: `${stamp}-complete`, completionHash: 'synthetic', deliveredBy: worker.id } })
  assert.equal(await db.order.count({ where: { id: order.id, status: 'PAID', ...EXPERT_ASSIGNMENT_SCOPE } }), 0, 'completed manual line leaves assignment scope')
  await assert.rejects(() => assignOrder(order.id, null, { actorId: worker.id, manager: true }), error => error.status === 409, 'fully completed mixed order stays closed to assignment')
  console.log('store-mixed-conversation-scope: mixed eligibility, parent closure and completed-line exclusion passed')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  await db.invoice.deleteMany({ where: { orderId: { in: ids.orders } } })
  await db.order.deleteMany({ where: { id: { in: ids.orders } } })
  await db.product.deleteMany({ where: { id: { in: ids.products } } })
  await db.user.deleteMany({ where: { id: { in: ids.users } } })
  await db.$disconnect()
})
