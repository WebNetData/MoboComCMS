const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const loadSource = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const load = loadSource({
  '@/platform/database/prisma': { db },
  '@/extensions/server/modules': { moduleGuard: async () => null, isModuleEnabled: async () => true },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }) },
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
})
const { POST_readiness } = load('src/modules/store/server/http/secure-requests.ts')
const { adminSecureRequestContext, customerSecureRequestContext } = load('src/modules/store/server/secure-requests.ts')
const stamp = 'ready-' + randomUUID()
const users = []
let product, order
async function user(name, role) {
  const row = await db.user.create({ data: {
    email: `${stamp}-${name}@example.invalid`, passwordHash: 'synthetic-only', role, status: 'ACTIVE',
    ...(role === 'ADMIN' ? { totpEnabledAt: new Date() } : {}),
  } })
  users.push(row.id)
  return row.id
}
async function command(actor, action, expected, local = true) {
  const req = new NextRequest(`http://localhost/api/store/orders/${order.id}/input-readiness`, {
    method: 'POST', headers: { 'x-fixture-user': String(actor), 'content-type': 'application/json', ...(local ? { Origin: 'http://localhost' } : {}) },
    body: JSON.stringify({ action, expected }),
  })
  const response = await POST_readiness(req, { params: Promise.resolve({ id: String(order.id) }) })
  return { status: response.status, ...(await response.json()) }
}
async function test() {
  const buyer = await user('buyer', 'CUSTOMER'), other = await user('other', 'CUSTOMER')
  const expert = await user('expert', 'ADMIN'), colleague = await user('colleague', 'ADMIN')
  product = await db.product.create({ data: { name: stamp, slug: stamp, kind: 'VIRTUAL', digitalMode: 'MANUAL', price: 2500, priceMinor: 2500n } })
  order = await db.order.create({ data: {
    userId: buyer, productId: product.id, status: 'PAID', totalAmount: 2500, totalMinor: 2500n, currency: 'IRT',
    invoice: { create: { userId: buyer, kind: 'BILLING', number: stamp, status: 'PAID', paidAt: new Date(), total: 2500, totalMinor: 2500n, currency: 'IRT' } },
    productDelivery: { create: {} },
  } })
  const context = actorId => adminSecureRequestContext(order.id, actorId, { actorId, manager: true })
  const assign = assigneeId => db.$transaction(async tx => {
    await tx.order.update({ where: { id: order.id }, data: { assigneeId } })
    await tx.orderEvent.create({ data: { orderId: order.id, status: 'ASSIGNED', visible: false, note: 'fixture assignment' } })
  })
  assert.equal((await customerSecureRequestContext(order.id, buyer)).readiness, null)
  assert.equal((await command(buyer, 'ready', null)).status, 409)
  await assign(expert)
  assert.equal((await command(other, 'ready', null)).status, 404)
  assert.equal((await command(buyer, 'ready', null, false)).status, 403)
  const [a, b] = await Promise.all([command(buyer, 'ready', null), command(buyer, 'ready', null)])
  assert.equal(a.status, 200)
  assert.deepEqual(b, a)
  assert.deepEqual((await context(expert)).readiness, a.readiness)
  await assert.rejects(context(colleague), /کارشناس مسئول/)
  const notices = () => db.userNotification.findMany({ where: { kind: 'STORE_INPUT_READY', userId: { in: users } } })
  const [notice, extra] = await notices()
  assert.equal(notice.userId, expert)
  assert.equal(notice.deliveryChannels, '-')
  assert.equal(extra, undefined)
  assert.equal(await db.backgroundJob.count({ where: { dedupeKey: { startsWith: `notification:${notice.id}:` } } }), 0)
  assert.equal(await db.orderSecureRequest.count({ where: { orderId: order.id } }), 0)
  const withdrawn = await command(buyer, 'withdraw', a.readiness.revision)
  assert.equal(withdrawn.status, 200)
  assert.equal(withdrawn.readiness.expiresAt, null)
  assert.equal((await notices())[0].expiresAt <= new Date(), true)
  assert.equal((await command(buyer, 'ready', a.readiness.revision)).status, 409)
  await db.storeInputReadiness.update({ where: { orderId: order.id }, data: { expiresAt: new Date(0) } })
  const next = await command(buyer, 'ready', a.readiness.revision)
  assert.equal(next.status, 200)
  assert.notEqual(next.readiness.revision, a.readiness.revision)
  assert.equal((await command(buyer, 'withdraw', a.readiness.revision)).status, 409)
  await assign(colleague)
  assert.equal((await context(colleague)).readiness.expiresAt, null)
  await assign(expert)
  assert.equal((await context(expert)).readiness.expiresAt, null, 'assignment roundtrip invalidates the first window')
  await db.user.update({ where: { id: expert }, data: { status: 'BANNED' } })
  assert.equal((await customerSecureRequestContext(order.id, buyer)).readiness, null)
  assert.equal((await command(buyer, 'ready', next.readiness.revision)).status, 409)
  await db.user.update({ where: { id: expert }, data: { status: 'ACTIVE' } })
  const final = await command(buyer, 'ready', next.readiness.revision)
  assert.equal(final.status, 200)
  await db.productDelivery.update({ where: { orderId: order.id }, data: { status: 'DELIVERED', deliveredAt: new Date() } })
  assert.equal((await customerSecureRequestContext(order.id, buyer)).readiness, null)
  assert.equal((await command(buyer, 'ready', final.readiness.revision)).status, 409)
  console.log('Readiness owner/expert, expiry, retry, withdrawal, work completion, handoff and Inbox scope passed')
}

test().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  await db.userNotification.deleteMany({ where: { kind: 'STORE_INPUT_READY', userId: { in: users } } })
  if (order) { await db.invoice.deleteMany({ where: { orderId: order.id } }); await db.order.delete({ where: { id: order.id } }) }
  if (product) await db.product.delete({ where: { id: product.id } })
  await db.user.deleteMany({ where: { id: { in: users } } })
  await db.$disconnect()
})
