const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const source = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const load = source({
  '@/platform/database/prisma': { db },
  '@/extensions/server/modules': { moduleGuard: async () => null, isModuleEnabled: async () => true },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }) },
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
})
const { PATCH_shipment } = load('src/modules/shipping/server/http/carriers.ts')
const { publicTracking } = load('src/modules/shipping/server/carriers.ts')
const { tehranDay } = load('src/shared/time/day.ts')
const stamp = 'redelivery-' + randomUUID()
const users = [], orders = []
let product

async function user(name, role) {
  const row = await db.user.create({ data: {
    email: `${stamp}-${name}@example.invalid`, passwordHash: 'synthetic-only', role, status: 'ACTIVE',
    ...(role === 'ADMIN' ? { totpEnabledAt: new Date() } : {}),
  } })
  users.push(row.id)
  return row.id
}

async function shipment(buyer, suffix) {
  const order = await db.order.create({ data: {
    userId: buyer, productId: product.id, status: 'PAID', totalAmount: 3000, totalMinor: 3000n, currency: 'IRT',
    invoice: { create: { userId: buyer, kind: 'BILLING', number: stamp + suffix, status: 'PAID', paidAt: new Date(), total: 3000, totalMinor: 3000n, currency: 'IRT' } },
    productDelivery: { create: { status: 'SHIPPED' } },
  } })
  orders.push(order.id)
  return db.shipment.create({ data: {
    orderId: order.id, waybill: 'RD-' + stamp.slice(-24).toUpperCase() + suffix, carrier: 'post-pishtaz', status: 'OUT_FOR_DELIVERY', feeMinor: 500n, parcels: 2,
    packages: { create: [1,2].map(position => ({ position, carrier: 'post-pishtaz', carrierName: 'پست آزمایشی', status: 'OUT_FOR_DELIVERY' })) },
  }, include: { packages: { orderBy: { position: 'asc' } } } })
}

async function patch(shipmentId, actor, data, origin = true) {
  const url = `http://localhost/api/admin/shipping/shipments/${shipmentId}`
  const req = new NextRequest(url, { method: 'PATCH', headers: {
    'x-fixture-user': String(actor), 'content-type': 'application/json', ...(origin ? { Origin: 'http://localhost' } : {}),
  }, body: JSON.stringify(data) })
  const response = await PATCH_shipment(req, { params: Promise.resolve({ id: String(shipmentId) }) })
  return { status: response.status, data: await response.json() }
}

async function main() {
  const buyer = await user('buyer', 'CUSTOMER'), manager = await user('manager', 'ADMIN')
  product = await db.product.create({ data: { name: stamp, slug: stamp, kind: 'PHYSICAL', price: 2500, priceMinor: 2500n } })
  const own = await shipment(buyer, 'A'), foreign = await shipment(buyer, 'B')
  const [parcel, sibling] = own.packages
  const attempted = { action: 'failure', reason: 'RECIPIENT_UNAVAILABLE', requestKey: randomUUID(), parcelId: parcel.id, version: 1 }
  const retryDay = tehranDay(new Date(Date.now() + 86400_000))
  const retry = { action: 'reschedule', retryDay, requestKey: randomUUID(), parcelId: parcel.id, version: 2 }
  assert.equal((await patch(own.id, buyer, attempted)).status, 403)
  assert.equal((await patch(own.id, manager, attempted, false)).status, 403)
  assert.equal((await patch(foreign.id, manager, attempted)).status, 404)
  assert.equal((await patch(own.id, manager, retry)).status, 409)
  const [first, replay] = await Promise.all([patch(own.id, manager, attempted), patch(own.id, manager, attempted)])
  assert.equal(first.status, 200, JSON.stringify(first))
  assert.equal(replay.status, 200, JSON.stringify(replay))
  assert.equal(await db.shipmentEvent.count({ where: { shipmentId: own.id, status: 'DELIVERY_FAILED' } }), 1)
  assert.equal((await patch(own.id, manager, { ...attempted, reason: 'ADDRESS_ISSUE' })).status, 409)
  assert.equal((await patch(own.id, manager, { ...retry, retryDay: '2021-01-01' })).status, 400)
  assert.equal((await patch(own.id, manager, { ...retry, version: 1 })).status, 409, 'stale version cannot schedule')
  const adjusted = await patch(own.id, manager, retry)
  assert.equal(adjusted.status, 200, JSON.stringify(adjusted))
  assert.equal(adjusted.data.packages[0].attempt.retryDay, retryDay)
  assert.equal(adjusted.data.packages[1].attempt.reason, null)
  assert.equal(adjusted.data.packages[1].version, sibling.version)
  assert.equal((await patch(own.id, manager, { ...attempted, requestKey: randomUUID(), version: 3 })).status, 409)
  const snapshot = await db.order.findUniqueOrThrow({ where: { id: own.orderId }, include: { productDelivery: true, invoice: true, shipment: true } })
  assert.equal(snapshot.productDelivery.status, 'SHIPPED')
  assert.equal(snapshot.invoice.status, 'PAID')
  assert.equal(snapshot.totalMinor, 3000n)
  assert.equal(snapshot.shipment.feeMinor, 500n)
  const tracking = await publicTracking(own.waybill)
  assert(tracking.events.some(event => event.status === 'REDELIVERY_SCHEDULED'))
  assert(tracking.packages.every(row => !('attempt' in row)))
  assert(!JSON.stringify(tracking).includes(retryDay))
  assert.equal(await db.userNotification.count({ where: { userId: buyer, deliveryChannels: '-', dedupeKey: { startsWith: 'shipment:attempt:' } } }), 2)
  console.log('Exact parcel, stale version, duplicate, privacy, expiry, scheduling and paid snapshots passed')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  await db.userNotification.deleteMany({ where: { userId: { in: users } } })
  await db.auditLog.deleteMany({ where: { actorUserId: { in: users } } })
  await db.shipmentEvent.deleteMany({ where: { shipment: { orderId: { in: orders } } } })
  await db.invoice.deleteMany({ where: { orderId: { in: orders } } })
  await db.order.deleteMany({ where: { id: { in: orders } } })
  if (product) await db.product.delete({ where: { id: product.id } })
  await db.user.deleteMany({ where: { id: { in: users } } })
  await db.$disconnect()
})
