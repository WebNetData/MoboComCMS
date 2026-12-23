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
  '@/extensions/server/runtime': { emitExtensionEvent: async () => {} },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }) },
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
})
const api = load('src/modules/shipping/server/http/consolidation.ts')
const shipping = load('src/modules/shipping/server/http/carriers.ts')
const { orderShipment, publicTracking } = load('src/modules/shipping/server/carriers.ts')
const { orderPacking, saveOrderPacking } = load('src/modules/store/server/packing.ts')
const { PACKING_CHECKS } = load('src/modules/store/domain/packing.ts')
const { transitionOrder } = load('src/modules/store/server/orders.ts')
const base = 'http://localhost:3000'
const stamp = 'consolidation-' + randomUUID()
const orders = [], users = []
const carrierSettingKey = 'shipping.carriers.v1'
let product, savedCarrierSetting
const address = {
  country: 'ایران', province: 'مازندران', city: 'قائم‌شهر', address: 'بلوار کارگر، ساختمان آزمایشی، پلاک ۱',
  phone: '989120000000', postalCode: '4761345678', recipient: 'گیرنده آزمایشی',
}

async function actor(suffix, role) {
  const user = await db.user.create({ data: {
    email: stamp + suffix + '@example.invalid', passwordHash: 'synthetic-only', role,
    smsAlerts: false, emailAlerts: false, pushAlerts: false, ...(role === 'ADMIN' && { totpEnabledAt: new Date() }),
  } })
  users.push(user.id)
  return user.id
}

async function order(buyer, suffix, overrides = {}) {
  const { address: destination = address, paymentMode = 'PREPAID', scheduledDate = '' } = overrides
  const row = await db.order.create({ data: {
    productId: product.id, userId: buyer, status: 'PAID', totalAmount: 12000, totalMinor: 12000n, currency: 'IRT',
    meta: JSON.stringify({ shippingMinor: '2000', shipping: { carrierId: 'post-pishtaz', paymentMode }, shippingAddress: destination }),
    productDelivery: { create: { address: JSON.stringify(destination), scheduledDate } },
    invoice: { create: { userId: buyer, number: stamp + suffix, status: 'PAID', paidAt: new Date(), total: 12000, totalMinor: 12000n, currency: 'IRT' } },
    lines: { create: { line: 0, productId: product.id, name: product.name, kind: 'PHYSICAL', unitPriceMinor: 10000n, listPriceMinor: 10000n, totalMinor: 10000n } },
  } })
  orders.push(row.id)
  return row.id
}

async function call(handler, userId, id, body, method = body ? 'POST' : 'GET', origin = true) {
  const req = new NextRequest(base + '/api/fixture', {
    method, headers: { 'x-fixture-user': String(userId), 'content-type': 'application/json', ...(origin && { Origin: base }) },
    ...(body && { body: JSON.stringify(body) }),
  })
  const result = await handler(req, { params: Promise.resolve({ id: String(id) }) })
  return { status: result.status, data: await result.json() }
}

async function pack(id, manager) {
  const scope = { actorId: manager, manager: true }
  const state = await orderPacking(id, scope)
  await saveOrderPacking(id, { snapshot: state.snapshot, revision: state.revision,
    checks: state.lines.map(line => ({ line: line.line, ...Object.fromEntries(PACKING_CHECKS.map(item => [item.key, true])) })),
  }, scope, async () => {}, async () => {})
}

async function main() {
  savedCarrierSetting = await db.setting.findUnique({ where: { key: carrierSettingKey } })
  await db.setting.upsert({ where: { key: carrierSettingKey }, create: { key: carrierSettingKey, value: '{"enabled":true}' }, update: { value: '{"enabled":true}' } })
  const [buyer, outsider, manager] = await Promise.all([actor('buyer', 'CUSTOMER'), actor('outsider', 'CUSTOMER'), actor('manager', 'ADMIN')])
  product = await db.product.create({ data: { name: 'Synthetic parcel item', slug: stamp, kind: 'PHYSICAL', price: 10000, priceMinor: 10000n, weightGrams: 500 } })
  const first = await order(buyer, '1'), second = await order(buyer, '2')
  const foreign = await order(outsider, '3')
  const otherAddress = await order(buyer, '4', { address: { ...address, postalCode: '4761345679' } })
  const collect = await order(buyer, '5', { paymentMode: 'COLLECT' })
  const otherWindow = await order(buyer, '6', { scheduledDate: '2027-01-15' })
  assert.deepEqual((await call(api.GET_customer, buyer, first)).data.candidates.map(item => item.id), [second])
  assert.deepEqual((await call(api.GET_customer, outsider, first)).data.candidates, [])
  assert.equal((await call(api.GET_manager, buyer, first)).status, 403)
  const request = selected => ({ action: 'request', orderIds: [selected], acknowledge: true, requestKey: randomUUID() })
  for (const blocked of [foreign, otherAddress, collect, otherWindow]) {
    assert.equal((await call(api.POST_customer, buyer, first, request(blocked))).status, 409)
  }
  assert.equal((await call(api.POST_customer, buyer, first, request(second), 'POST', false)).status, 403)
  const command = request(second)
  const results = await Promise.all([call(api.POST_customer, buyer, first, command), call(api.POST_customer, buyer, first, request(second))])
  assert.deepEqual(results.map(item => item.status).sort(), [200, 409])
  let requestState = results.find(item => item.status === 200).data.request
  assert.deepEqual(requestState.orderIds, [first, second])
  assert.equal((await call(api.POST_customer, outsider, first, { action: 'withdraw', id: requestState.id, version: 1 })).status, 404)
  assert.equal((await call(api.POST_customer, buyer, second, { action: 'withdraw', id: requestState.id, version: 1 })).data.request.state, 'WITHDRAWN')
  const finalCommand = request(second)
  const created = await call(api.POST_customer, buyer, first, finalCommand)
  assert.equal(created.status, 200, JSON.stringify(created.data))
  requestState = created.data.request
  assert.equal((await call(api.POST_customer, buyer, first, finalCommand)).data.request.id, requestState.id)

  const issue = { orderId: second, consolidationId: requestState.id, consolidationVersion: requestState.version, trackingCode: 'SYN-COMBINED-A' }
  await pack(first, manager)
  assert.equal((await call(shipping.POST_shipments, manager, second, issue)).status, 409, 'both packing checks required')
  await pack(second, manager)
  await assert.rejects(transitionOrder({ orderId: second, to: 'SHIPPED', actorId: manager, notify: false }), error => error.code === 'CONSOLIDATION_PENDING')
  assert.equal((await call(shipping.POST_shipments, manager, first, { orderId: first, carrier: 'post-pishtaz' })).status, 409)
  const issued = await call(shipping.POST_shipments, manager, second, issue)
  assert.equal(issued.status, 201, JSON.stringify(issued.data))
  assert.equal((await call(shipping.POST_shipments, manager, second, issue)).status, 404)
  const shared = issued.data
  const notice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: `shipping:consolidation:${requestState.id}:issued` } })
  assert.equal(notice.userId, buyer)
  assert.equal(notice.titleEn, 'Consolidated waybill ready')
  assert.equal(notice.bodyEn, 'Shared tracking is available on your orders page.')
  assert.equal(notice.bodyFa, 'رهگیری مشترک در صفحهٔ سفارش‌ها در دسترس است.')
  assert.equal(shared.orderId, first)
  assert.equal((await orderShipment(second, buyer)).id, shared.id)
  assert.equal(await orderShipment(second, outsider), null)
  assert.equal(await db.shipment.count({ where: { orderId: { in: [first, second] } } }), 1)
  assert.equal((await db.shipment.findUniqueOrThrow({ where: { id: shared.id } })).feeMinor, 4000n)
  for (const status of ['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED']) {
    const [parcel] = (await orderShipment(second, buyer)).packages
    const update = await call(shipping.PATCH_shipment, manager, shared.id, { parcelId: parcel.id, version: parcel.version, status }, 'PATCH')
    assert.equal(update.status, 200, JSON.stringify(update.data))
    const deliveries = await db.productDelivery.findMany({ where: { orderId: { in: [first, second] } } })
    assert(deliveries.every(row => row.status === (status === 'DELIVERED' ? 'DELIVERED' : 'SHIPPED')))
  }
  const publicView = await publicTracking(shared.waybill)
  assert.equal(publicView.waybill, shared.waybill)
  assert(!('orderId' in publicView) && !('receiver' in publicView) && !('fee' in publicView))
  assert(!JSON.stringify(publicView).includes(address.phone))
  const invoices = await db.invoice.findMany({ where: { orderId: { in: [first, second] } } })
  assert.equal(invoices.length, 2)
  assert(invoices.every(row => row.status === 'PAID' && row.totalMinor === 12000n))
  console.log('Same buyer, exact destination and terms, concurrent consent, packing fence, shared tracking and separate paid invoices passed')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  if (savedCarrierSetting) await db.setting.upsert({ where: { key: carrierSettingKey }, create: savedCarrierSetting, update: { value: savedCarrierSetting.value } })
  else if (savedCarrierSetting === null) await db.setting.deleteMany({ where: { key: carrierSettingKey } })
  await db.shipmentConsolidation.deleteMany({ where: { buyerId: { in: users } } })
  await db.userNotification.deleteMany({ where: { userId: { in: users } } })
  await db.auditLog.deleteMany({ where: { actorUserId: { in: users } } })
  await db.shipmentEvent.deleteMany({ where: { shipment: { orderId: { in: orders } } } })
  await db.invoice.deleteMany({ where: { orderId: { in: orders } } })
  await db.order.deleteMany({ where: { id: { in: orders } } })
  if (product) await db.product.delete({ where: { id: product.id } })
  await db.user.deleteMany({ where: { id: { in: users } } })
  await db.$disconnect()
})
