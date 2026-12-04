const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const source = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const load = source({ '@/platform/database/prisma': { db } })
const { PACKING_CHECKS } = load('src/modules/store/domain/packing.ts')
const { freezeReadyFirstDispatch } = load('src/modules/shipping/domain/physical-dispatch-plan.ts')
const { orderPacking, saveOrderPacking, assertOrderDispatchReady } = load('src/modules/store/server/packing.ts')
const { createShipment, updateShipment, updateShipmentParcel, orderShipment, publicTracking } = load('src/modules/shipping/server/carriers.ts')
const { transitionOrder } = load('src/modules/store/server/orders.ts')
const { customerReturnInfo, decideReturn, refundReturn } = load('src/modules/store/server/returns.ts')
const { refundPaidInvoice } = load('src/modules/billing/server/order-closure.ts')
const stamp = 'ready-first-packing-' + randomUUID()
const carrierSettingKey = 'shipping.carriers.v1'
let manager, buyer, product, order, savedCarrierSetting
const terms = JSON.stringify({ preorder: { expectedOn: '2027-01-23', delayPolicy: 'در صورت تأخیر فروشگاه اطلاع می‌دهد.' } })
const checks = line => ({ line, ...Object.fromEntries(PACKING_CHECKS.map(item => [item.key, true])) })

async function main() {
  savedCarrierSetting = await db.setting.findUnique({ where: { key: carrierSettingKey } })
  await db.setting.upsert({ where: { key: carrierSettingKey }, create: { key: carrierSettingKey, value: '{"enabled":true}' }, update: { value: '{"enabled":true}' } })
  manager = await db.user.create({ data: { email: stamp + '-staff@example.invalid', passwordHash: 'synthetic-only', role: 'ADMIN' } })
  buyer = await db.user.create({ data: { email: stamp + '-buyer@example.invalid', passwordHash: 'synthetic-only' } })
  product = await db.product.create({ data: { name: 'Synthetic packing item', slug: stamp, kind: 'PHYSICAL', price: 6000, priceMinor: 6000n } })
  const lines = [0, 1].map(line => ({
    line, name: product.name, productId: product.id, kind: 'PHYSICAL', unitPriceMinor: 6000n, listPriceMinor: 6000n, totalMinor: 6000n,
    purchaseInfo: line === 1 ? terms : '{}',
  }))
  order = await db.order.create({ data: {
    userId: buyer.id, productId: product.id, status: 'PAID', totalAmount: 12000, totalMinor: 12000n, currency: 'IRT',
    invoice: { create: { userId: buyer.id, number: stamp, status: 'PAID', paidAt: new Date(), total: 12000, totalMinor: 12000n } },
    productDelivery: { create: {} }, lines: { create: lines },
    meta: JSON.stringify({ physicalDispatch: freezeReadyFirstDispatch(lines), shipping: { carrierId: 'post-pishtaz' } }),
  } })
  const scope = { actorId: manager.id, manager: true }
  const read = () => orderPacking(order.id, scope)
  const ready = index => db.$transaction(tx => assertOrderDispatchReady(tx, order.id, index))
  const write = (current, index, line) => saveOrderPacking(order.id, {
    snapshot: current.snapshot, revision: current.revision, dispatchGroup: index, checks: [checks(line)],
  }, scope, async () => {}, async () => {})

  const first = await read()
  assert.deepEqual(first.dispatchGroups.map(group => [group.lines, group.verified]), [[[0], false], [[1], false]])
  await assert.rejects(ready(0), error => error.code === 'PACKING_REQUIRED')
  await assert.rejects(write(first, 0, 1), error => error.code === 'PACKING_INCOMPLETE')
  const packedFirst = await write(first, 0, 0)
  assert.deepEqual(packedFirst.dispatchGroups.map(group => group.verified), [true, false])
  assert.equal(packedFirst.completed.current, false)
  await ready(0)
  await assert.rejects(ready(1), error => error.code === 'PACKING_REQUIRED')
  await assert.rejects(ready(), error => error.code === 'PACKING_REQUIRED')
  await assert.rejects(write(first, 1, 1), error => error.code === 'CONFLICT')
  const shipment = await createShipment({ orderId: order.id, carrier: 'post-pishtaz', actorId: manager.id })
  const view = await orderShipment(order.id, buyer.id)
  assert.equal(view.packages.length, 2)
  assert.deepEqual(view.packages.map(row => row.dispatch.estimatedReadyOn), [null, '2027-01-23'])
  assert(view.packages.every(row => row.dispatch.items.length === 1))
  assert((await publicTracking(view.waybill)).packages.every(row => !('dispatch' in row)))
  const stage = async () => (await db.productDelivery.findUniqueOrThrow({ where: { orderId: order.id } })).status
  const move = async (position, status) => {
    const parcel = await db.shipmentParcel.findUniqueOrThrow({ where: { shipmentId_position: { shipmentId: shipment.id, position } } })
    return updateShipmentParcel({ shipmentId: shipment.id, parcelId: parcel.id, version: parcel.version, actorId: manager.id, status })
  }
  await assert.rejects(updateShipment({ id: shipment.id, status: 'PICKED_UP', actorId: manager.id }), error => error.code === 'DISPATCH_PARCEL_REQUIRED')
  await assert.rejects(move(2, 'PICKED_UP'), error => error.code === 'PACKING_REQUIRED')
  await move(1, 'PICKED_UP')
  await move(1, 'DELIVERED')
  assert.equal(await stage(), 'PROCESSING', 'one delivered parcel does not close the order')
  assert.equal((await customerReturnInfo(buyer.id, order.id)).eligibility.cancel, false)
  await assert.rejects(transitionOrder({ orderId: order.id, to: 'CANCELLED', actorId: manager.id, restock: true }), error => error.code === 'PARTIAL_DISPATCH')
  const invoice = await db.invoice.findUniqueOrThrow({ where: { orderId: order.id } })
  const financeRefund = await refundPaidInvoice(invoice, { totalMinor: 12000n, walletMinor: 12000n, actorId: manager.id, by: 'synthetic-only' })
  assert.equal(financeRefund.status, 409)
  assert.equal(await db.payment.count({ where: { invoiceId: invoice.id } }), 0)
  assert.equal((await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).status, 'PAID')
  const staleCancel = await db.returnRequest.create({ data: {
    userId: buyer.id, orderId: order.id, number: stamp, kind: 'CANCEL', requestedMinor: 12000n, currency: 'IRT',
  } })
  await assert.rejects(decideReturn({ id: staleCancel.id, action: 'approve', actorId: manager.id }), error => error.code === 'PARTIAL_DISPATCH')
  await assert.rejects(refundReturn({ id: staleCancel.id, actorId: null, restock: true }), error => error.code === 'PARTIAL_DISPATCH')
  assert.equal(await db.walletTx.count({ where: { userId: buyer.id } }), 0)
  assert.equal((await db.returnRequest.findUniqueOrThrow({ where: { id: staleCancel.id } })).status, 'REQUESTED')
  await db.returnRequest.delete({ where: { id: staleCancel.id } })
  const both = await write(packedFirst, 1, 1)
  assert.equal(both.completed.current, true)
  assert.deepEqual(both.dispatchGroups.map(group => group.verified), [true, true])
  await ready()
  await assert.rejects(transitionOrder({ orderId: order.id, to: 'DELIVERED', actorId: manager.id, notify: false }), error => error.code === 'DISPATCH_PARCEL_REQUIRED')
  await move(2, 'PICKED_UP')
  assert.equal(await stage(), 'SHIPPED')
  await move(2, 'DELIVERED')
  assert.equal(await stage(), 'DELIVERED')
  await db.orderLine.updateMany({ where: { orderId: order.id, line: 1 }, data: { variantName: 'تغییر پس از کنترل' } })
  await assert.rejects(ready(1), error => error.code === 'PACKING_REQUIRED')
  assert.equal((await db.invoice.findUniqueOrThrow({ where: { orderId: order.id } })).totalMinor, 12000n)
  console.log('Exact packing, first parcel handoff, final delivery fence, private parcel contents and unchanged paid amount passed')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  if (savedCarrierSetting) await db.setting.upsert({ where: { key: carrierSettingKey }, create: savedCarrierSetting, update: { value: savedCarrierSetting.value } })
  else if (savedCarrierSetting === null) await db.setting.deleteMany({ where: { key: carrierSettingKey } })
  if (order) {
    await db.returnRequest.deleteMany({ where: { orderId: order.id } })
    await db.userNotification.deleteMany({ where: { userId: buyer.id } })
    await db.shipmentEvent.deleteMany({ where: { shipment: { orderId: order.id } } })
    await db.invoice.deleteMany({ where: { orderId: order.id } })
    await db.order.delete({ where: { id: order.id } })
  }
  if (product) await db.product.delete({ where: { id: product.id } })
  await db.user.deleteMany({ where: { id: { in: [manager?.id, buyer?.id].filter(Boolean) } } })
  await db.$disconnect()
})
