const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const source = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const load = source({ '@/platform/database/prisma': { db } })
const { holdExpressSlot } = load('src/modules/store/server/expert-operations/express-capacity.ts')
const { activeExpressSlots } = load('src/modules/store/server/expert-operations/capacity.ts')
const { assertExpertAssignment, serviceCapacity } = load('src/modules/store/server/expert-operations/routing.ts')
const { assignOrder } = load('src/modules/store/server/order-work.ts')
const stamp = 'express-capacity-' + randomUUID()
const orders = [], users = []
let product
const terms = { startWithinMinutes: 45, surchargeMinor: '25000', requirements: 'آماده‌بودن اطلاعات سفارش' }

async function actor(suffix, role) {
  const user = await db.user.create({ data: { email: stamp + suffix + '@example.invalid', passwordHash: 'synthetic-only', role } })
  users.push(user.id)
  return user.id
}

async function pending(buyerId, quantity = 1) {
  const order = await db.order.create({ data: {
    userId: buyerId, productId: product.id, currency: 'IRT', totalAmount: 35000, totalMinor: 35000n,
    lines: { create: { productId: product.id, name: product.name, kind: 'VIRTUAL', deliveryMode: 'MANUAL', quantity } },
  } })
  orders.push(order.id)
  return order.id
}

async function test() {
  const [expertId, buyerId] = await Promise.all([actor('expert', 'ADMIN'), actor('buyer', 'CUSTOMER')])
  product = await db.product.create({ data: {
    name: 'Synthetic expert service', slug: stamp, kind: 'VIRTUAL', digitalMode: 'MANUAL', price: 10000, priceMinor: 10000n, currency: 'IRT',
  } })
  const policy = { templates: [{ productId: product.id, showCapacity: true, steps: [{ key: 'start', label: 'شروع', skill: 'fixture' }] }] }
  await db.setting.upsert({
    where: { key: 'store.expert-operations.v1' },
    create: { key: 'store.expert-operations.v1', value: JSON.stringify(policy) }, update: { value: JSON.stringify(policy) },
  })
  const presence = new Date(Date.now() + 10 * 60000)
  await db.storeExpertProfile.create({ data: {
    userId: expertId, capacity: 1, presence: 'AVAILABLE', availableUntil: presence, skills: '["fixture"]', productIds: JSON.stringify([product.id]),
  } })
  const [first, second, bundle] = await Promise.all([pending(buyerId), pending(buyerId), pending(buyerId, 2)])
  const hold = (orderId, termsOverride = terms) => db.$transaction(tx => holdExpressSlot(tx, {
    orderId, productId: product.id, expertId, currency: 'IRT', terms: termsOverride,
  }))
  const assignable = orderId => db.$transaction(tx => assertExpertAssignment(tx, {
    orderId, targetId: expertId, actorId: expertId, manager: true,
  }))
  assert.equal(await serviceCapacity(product.id), 'AVAILABLE')
  await assert.rejects(hold(bundle), error => error.code === 'EXPRESS_UNAVAILABLE')
  const concurrent = await Promise.allSettled([hold(first), hold(second)])
  const winner = concurrent.find(item => item.status === 'fulfilled').value
  const missed = concurrent.find(item => item.status === 'rejected')
  assert(missed && missed.reason.code === 'EXPRESS_CAPACITY')
  const other = winner.orderId === first ? second : first
  assert.equal(winner.holdUntil.toISOString(), presence.toISOString())
  assert.equal(winner.surchargeMinor, 25000n)
  assert.equal((await hold(winner.orderId)).orderId, winner.orderId)
  await assert.rejects(hold(winner.orderId, { ...terms, surchargeMinor: '27000' }), error => error.code === 'EXPRESS_HOLD_CHANGED')
  assert.equal(await serviceCapacity(product.id), 'QUEUED')
  const ordinary = await pending(buyerId)
  await db.order.updateMany({ where: { id: ordinary, status: 'PENDING' }, data: { status: 'PAID' } })
  await db.productDelivery.create({ data: { orderId: ordinary, status: 'PROCESSING' } })
  await assert.rejects(assignable(ordinary), error => error.code === 'EXPERT_CAPACITY')

  const inPast = new Date(Date.now() - 15000)
  await db.storeExpressSlot.updateMany({ where: { orderId: winner.orderId }, data: { holdUntil: inPast, createdAt: new Date(inPast.getTime() - 15000) } })
  assert.equal(await db.storeExpressSlot.count({ where: activeExpressSlots(new Date(), expertId) }), 0)
  assert.equal(await serviceCapacity(product.id), 'AVAILABLE')
  assert.equal((await hold(other)).orderId, other)
  const now = new Date()
  await db.order.updateMany({ where: { id: other, status: 'PENDING' }, data: { status: 'PAID' } })
  await db.invoice.create({ data: { userId: buyerId, orderId: other, number: stamp, status: 'PAID', paidAt: now, total: 35000, totalMinor: 35000n, currency: 'IRT' } })
  assert.equal(await db.storeExpressSlot.count({ where: activeExpressSlots(now, expertId) }), 1, 'settled order holds capacity before fulfilment initializes')
  await db.productDelivery.create({ data: { orderId: other, status: 'PROCESSING' } })
  assert.equal(await db.storeExpressSlot.count({ where: activeExpressSlots(now, expertId) }), 1)
  assert.equal((await assignable(other)).enforced, true, 'assignment can consume its own reservation')
  await db.order.updateMany({ where: { id: other, status: 'PAID', assigneeId: null }, data: { assigneeId: expertId } })
  assert.equal(await db.storeExpressSlot.count({ where: activeExpressSlots(now, expertId) }), 0, 'assignment owns the occupied slot')
  const third = await pending(buyerId)
  await assert.rejects(hold(third), error => error.code === 'EXPRESS_CAPACITY')
  await db.productDelivery.updateMany({ where: { orderId: other, status: 'PROCESSING' }, data: { status: 'DELIVERED', deliveredAt: now } })
  assert.equal((await hold(third)).orderId, third)
  await db.order.updateMany({ where: { id: third, status: 'PENDING' }, data: { status: 'CANCELLED' } })
  const fourth = await pending(buyerId)
  const race = await Promise.allSettled([
    hold(fourth),
    assignOrder(ordinary, expertId, { actorId: expertId, manager: true }),
  ])
  assert.equal(race.filter(row => row.status === 'fulfilled').length, 1)
  assert.match(race.find(row => row.status === 'rejected').reason.code, /^(EXPRESS|EXPERT)_CAPACITY$/)
  assert.equal(await db.walletTx.count({ where: { userId: buyerId } }), 0)
  assert.equal(await db.order.count({ where: { id: { in: orders }, totalMinor: 35000n } }), 6)
  console.log('Express capacity: exact profile, concurrent slot holds, expiry, paid and assigned occupancy, and unchanged amounts passed')
}

test().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  await db.invoice.deleteMany({ where: { orderId: { in: orders } } })
  await db.order.deleteMany({ where: { id: { in: orders } } })
  await db.storeExpertProfile.deleteMany({ where: { userId: { in: users } } })
  if (product) await db.product.delete({ where: { id: product.id } })
  await db.user.deleteMany({ where: { id: { in: users } } })
  await db.$disconnect()
})
