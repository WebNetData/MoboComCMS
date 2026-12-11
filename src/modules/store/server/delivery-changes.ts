import type { OrderDeliveryChange, Prisma } from '@prisma/client'
import { createHash } from 'node:crypto'
import { db } from '@/platform/database/prisma'
import { StoreError } from '@/modules/store/domain/store'
import { assertFeeAcknowledged, cleanDeliveryAddress, decodeAddress, encodeAddress } from '@/modules/store/domain/delivery-changes'
import { lockOrderDispatch } from '@/modules/store/server/packing'
import { orderVisibility, type OrderWorkScope } from '@/modules/store/server/order-work'
import { checkoutCarrier } from '@/modules/shipping/server/carriers'
import { deliverySchedule, getDeliverySettings, moveDeliveryBooking } from '@/modules/shipping/server/shipping'
import { shippingFeeMinor } from '@/modules/shipping/domain/shipping'
import { physicalShippingSubtotal } from '@/modules/shipping/domain/physical-subtotal'

type Tx = Prisma.TransactionClient
type Audit = (tx: Tx, changeId: number) => Promise<unknown>
const OPEN_STATES = ['PENDING', 'PROCESSING', 'PACKED']
function parse(value: string): Record<string, unknown> {
  try {
    const data = JSON.parse(value)
    if (data && typeof data === 'object' && !Array.isArray(data)) return data
  } catch { /* Older deliveries can have an empty address snapshot. */ }
  return {}
}
const view = (row: OrderDeliveryChange) => ({ id: row.id, orderId: row.orderId, status: row.status, oldAddress: decodeAddress(row.oldAddress), newAddress: decodeAddress(row.newAddress), fromFeeMinor: row.fromFeeMinor.toString(), newFeeMinor: row.newFeeMinor.toString(), currency: row.currency, reason: row.reason, reviewNote: row.reviewNote, originalDeliveryUpdatedAt: row.originalDeliveryUpdatedAt.toISOString(), requestedAt: row.requestedAt.toISOString(), updatedAt: row.updatedAt.toISOString(), decidedAt: row.decidedAt?.toISOString() || null })

async function quote(order: { lines: { productId: number | null; quantity: number; kind: string; totalMinor: bigint }[]; totalMinor: bigint; currency: string; meta: string }, address: ReturnType<typeof cleanDeliveryAddress>, tx: Tx) {
  const meta = parse(order.meta)
  const oldShipping = BigInt(String(meta.shippingMinor || '0'))
  const itemMinor = order.lines.length ? physicalShippingSubtotal(order.lines, BigInt(String(meta.discountMinor || '0'))) : order.totalMinor > oldShipping ? order.totalMinor - oldShipping : 0n
  const lines = order.lines.filter(line => line.kind === 'PHYSICAL').map(({ productId, quantity }) => ({ productId, quantity }))
  const carrierId = String((meta.shipping as Record<string, unknown> | undefined)?.carrierId || '')
  const priced = await checkoutCarrier({ carrierId, lines, dest: address, itemMinor, currency: order.currency }, tx)
  if (priced) return priced.feeMinor
  return shippingFeeMinor(await getDeliverySettings(), order.currency, itemMinor)
}

async function current(tx: Tx, id: number, userId: number, scope?: OrderWorkScope) {
  const order = await tx.order.findFirst({ where: { id, userId, status: 'PAID', ...orderVisibility(scope), productDelivery: { is: { status: { in: OPEN_STATES } } }, pickup: { is: null }, shipment: { is: null }, shipmentMemberships: { none: { closedAt: null } }, lines: { some: { kind: 'PHYSICAL' } } }, select: { id: true, userId: true, status: true, totalMinor: true, currency: true, meta: true, lines: { select: { productId: true, quantity: true, kind: true, totalMinor: true } }, productDelivery: { select: { address: true, updatedAt: true } }, deliveryBooking: { select: { date: true, slotId: true } }, deliveryChanges: { where: { status: 'REQUESTED' }, select: { id: true }, take: 1 } } })
  if (!order) throw new StoreError('این سفارش برای تغییر آدرس ارسال در دسترس نیست', 409, 'ORDER_NOT_ELIGIBLE')
  if (order.deliveryChanges.length) throw new StoreError('یک درخواست تغییر آدرس هنوز تعیین تکلیف نشده است', 409, 'DELIVERY_CHANGE_PENDING')
  if (!order.productDelivery) throw new StoreError('اطلاعات تحویل سفارش پیدا نشد', 409, 'ORDER_NOT_ELIGIBLE')
  return { ...order, productDelivery: order.productDelivery }
}

export async function customerDeliveryChanges(orderId: number, userId: number) {
  const order = await db.order.findFirst({ where: { id: orderId, userId }, select: { id: true, status: true, saleSource: true, lines: { select: { kind: true } }, productDelivery: { select: { status: true, updatedAt: true } }, deliveryBooking: { select: { date: true, slotId: true } }, pickup: { select: { orderId: true } }, shipment: { select: { id: true } }, shipmentMemberships: { where: { closedAt: null }, select: { consolidationId: true } }, deliveryChanges: { orderBy: { requestedAt: 'desc' }, take: 20 } } })
  if (!order) return null
  const eligible = order.status === 'PAID' && order.lines.some(line => line.kind === 'PHYSICAL') && OPEN_STATES.includes(order.productDelivery?.status || '') && !order.pickup && !order.shipment && !order.shipmentMemberships.length
  const canSchedule = eligible && order.deliveryBooking && !order.deliveryChanges.some(change => change.status === 'REQUESTED')
  const schedule = canSchedule ? (await deliverySchedule()).days.flatMap(day => day.slots.filter(slot => slot.available &&
    (day.date !== order.deliveryBooking?.date || slot.id !== order.deliveryBooking?.slotId)).map(slot => ({ date: day.date, id: slot.id, label: slot.label }))) : []
  return { eligible, changes: order.deliveryChanges.map(row => view(row)), schedule, version: order.productDelivery?.updatedAt.toISOString() ?? '' }
}

async function quotedAddress(tx: Tx, order: Awaited<ReturnType<typeof current>>, addressId: number) {
  const saved = await tx.userAddress.findFirst({ where: { id: addressId, userId: order.userId ?? -1 } })
  if (!saved) throw new StoreError('آدرس ذخیره‌شده پیدا نشد', 404, 'ADDRESS_NOT_FOUND')
  const address = cleanDeliveryAddress(saved)
  const newFee = await quote(order, address, tx)
  const fromFee = BigInt(String(parse(order.meta).shippingMinor || '0'))
  const addressVersion = createHash('sha256').update(encodeAddress(address)).digest('hex')
  return { address, addressVersion, newFee, fromFee }
}

export async function previewDeliveryChange(orderId: number, userId: number, addressId: number) {
  return db.$transaction(async tx => {
    const order = await current(tx, orderId, userId)
    const { addressVersion, newFee, fromFee } = await quotedAddress(tx, order, addressId)
    return { addressId, addressVersion, version: order.productDelivery.updatedAt.toISOString(), fromFeeMinor: String(fromFee), newFeeMinor: String(newFee), currency: order.currency }
  })
}

export async function requestDeliveryChange(input: { orderId: number; userId: number; addressId: number; reason?: unknown; preview?: { version: unknown; addressVersion: unknown; newFeeMinor: unknown; fromFeeMinor: unknown } }) {
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, input.orderId)
    const order = await current(tx, input.orderId, input.userId)
    const { address, addressVersion, newFee, fromFee } = await quotedAddress(tx, order, input.addressId)
    const oldAddress = JSON.stringify(parse(order.productDelivery.address))
    const version = order.productDelivery.updatedAt
    if (input.preview && (input.preview.version !== version.toISOString() || input.preview.addressVersion !== addressVersion ||
      input.preview.newFeeMinor !== String(newFee) || input.preview.fromFeeMinor !== String(fromFee))) {
      throw new StoreError('اطلاعات سفارش یا هزینه تغییر کرده است. دوباره برآورد را دریافت کنید.', 409, 'STALE_QUOTE')
    }
    const selfApproved = !!input.preview && fromFee === newFee
    if (selfApproved) {
      const applied = await tx.productDelivery.updateMany({ where: { orderId: order.id, updatedAt: version, status: { in: OPEN_STATES } }, data: { address: encodeAddress(address) } })
      if (applied.count !== 1) throw new StoreError('نشانی هم‌زمان تغییر کرد', 409, 'STALE_DELIVERY')
    }
    const reason = String(input.reason ?? '').replace(/[<>\u0000-\u001f]/g, ' ').trim().slice(0, 500)
    const created = await tx.orderDeliveryChange.create({ data: { orderId: order.id, openOrderKey: selfApproved ? null : order.id, oldAddress, newAddress: encodeAddress(address), originalDeliveryUpdatedAt: version, fromFeeMinor: fromFee, newFeeMinor: newFee, currency: order.currency, reason, requestedById: input.userId,
      ...(selfApproved ? { status: 'APPROVED', decidedAt: new Date(), decidedById: input.userId } : {}) } })
    await tx.orderEvent.create({ data: { orderId: order.id, status: selfApproved ? 'DELIVERY_CHANGE_APPROVED' : 'DELIVERY_CHANGE_REQUESTED', visible: true, actorId: input.userId, note: selfApproved ? 'نشانی ارسال بدون تغییر کرایه به‌روزرسانی شد' : 'درخواست تغییر نشانی ارسال ثبت شد' } })
    return view(created)
  })
}

export async function rescheduleOrderDelivery(input: { orderId: number; userId: number; date: string; slotId: string; version: unknown }) {
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, input.orderId)
    const order = await current(tx, input.orderId, input.userId)
    if (!order.deliveryBooking || input.version !== order.productDelivery.updatedAt.toISOString()) throw new StoreError('زمان تحویل در دسترس نیست یا سفارش تغییر کرده است.', 409, 'STALE_DELIVERY')
    const delivery = await moveDeliveryBooking(tx, order.id, order.deliveryBooking, input.date, input.slotId)
    const changed = await tx.productDelivery.updateMany({ where: { orderId: order.id, updatedAt: order.productDelivery.updatedAt, status: { in: OPEN_STATES } },
      data: { scheduledDate: delivery.date, scheduledSlot: delivery.slot.label } })
    if (changed.count !== 1) throw new StoreError('زمان تحویل هم‌زمان تغییر کرد', 409, 'STALE_DELIVERY')
    await tx.orderEvent.create({ data: { orderId: order.id, status: 'NOTE', visible: true, actorId: input.userId, note: 'زمان ارسال به درخواست مشتری به‌روزرسانی شد' } })
    return { date: delivery.date, slot: delivery.slot.label }
  })
}

export async function adminDeliveryChanges(orderId: number, scope: OrderWorkScope) {
  const order = await db.order.findFirst({ where: { id: orderId, productId: { not: null }, ...orderVisibility(scope) }, select: { id: true, deliveryChanges: { orderBy: { requestedAt: 'desc' }, take: 20 } } })
  return order ? { changes: order.deliveryChanges.map(row => view(row)), manager: scope.manager } : null
}

export async function decideDeliveryChange(input: { orderId: number; changeId: number; expectedChangeUpdatedAt: string; action: 'approve' | 'reject'; acknowledgeFeeDifference?: unknown; note?: unknown; actorId: number; scope: OrderWorkScope; authorize: (tx: Tx) => Promise<void>; audit: Audit }) {
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, input.orderId)
    await input.authorize(tx)
    const order = await tx.order.findFirst({ where: { id: input.orderId, productId: { not: null }, ...orderVisibility(input.scope) }, select: { id: true, userId: true, status: true, totalMinor: true, currency: true, meta: true, lines: { select: { productId: true, quantity: true, kind: true, totalMinor: true } }, productDelivery: { select: { address: true, status: true, updatedAt: true } }, pickup: { select: { orderId: true } }, shipment: { select: { id: true } } } })
    const change = await tx.orderDeliveryChange.findFirst({ where: { id: input.changeId, orderId: input.orderId, status: 'REQUESTED' } })
    if (!order || !change) throw new StoreError('درخواست باز پیدا نشد', 404, 'CHANGE_NOT_FOUND')
    if (change.updatedAt.toISOString() !== input.expectedChangeUpdatedAt) throw new StoreError('درخواست هم‌زمان تغییر کرده است؛ صفحه را تازه کنید', 409, 'STALE_CHANGE')
    if (input.action === 'approve') {
      if (await tx.shipmentConsolidationMember.count({ where: { orderId: order.id, closedAt: null } })) throw new StoreError('این سفارش به مرسولهٔ تجمیعی اضافه شده است.', 409, 'STALE_DELIVERY')
      if (order.status !== 'PAID' || !OPEN_STATES.includes(order.productDelivery?.status || '') || order.pickup || order.shipment || !order.productDelivery || order.productDelivery.updatedAt.getTime() !== change.originalDeliveryUpdatedAt.getTime() || JSON.stringify(parse(order.productDelivery.address)) !== JSON.stringify(parse(change.oldAddress))) throw new StoreError('نشانی یا وضعیت ارسال پس از ثبت درخواست تغییر کرده است', 409, 'STALE_DELIVERY')
      const address = decodeAddress(change.newAddress)
      const latestFee = await quote(order, address, tx)
      if (latestFee !== change.newFeeMinor) throw new StoreError('هزینه ارسال از زمان درخواست تغییر کرده است؛ درخواست تازه‌ای لازم است', 409, 'STALE_QUOTE')
      assertFeeAcknowledged(change.fromFeeMinor, change.newFeeMinor, input.acknowledgeFeeDifference)
      const updated = await tx.productDelivery.updateMany({ where: { orderId: order.id, updatedAt: change.originalDeliveryUpdatedAt, address: order.productDelivery.address, status: { in: OPEN_STATES } }, data: { address: change.newAddress } })
      if (updated.count !== 1) throw new StoreError('نشانی ارسال هم‌زمان تغییر کرده است', 409, 'STALE_DELIVERY')
    }
    const changed = await tx.orderDeliveryChange.updateMany({ where: { id: change.id, status: 'REQUESTED', updatedAt: change.updatedAt }, data: { status: input.action === 'approve' ? 'APPROVED' : 'REJECTED', openOrderKey: null, decidedById: input.actorId, decidedAt: new Date(), reviewNote: String(input.note ?? '').replace(/[<>\u0000-\u001f]/g, ' ').trim().slice(0, 500) } })
    if (changed.count !== 1) throw new StoreError('درخواست هم‌زمان تعیین تکلیف شد', 409, 'CONFLICT')
    await tx.orderEvent.create({ data: { orderId: order.id, status: input.action === 'approve' ? 'DELIVERY_CHANGE_APPROVED' : 'DELIVERY_CHANGE_REJECTED', visible: true, actorId: input.actorId, note: input.action === 'approve' ? 'نشانی ارسال به‌روزرسانی شد' : 'درخواست تغییر نشانی رد شد' } })
    await input.audit(tx, change.id)
    return view(await tx.orderDeliveryChange.findUniqueOrThrow({ where: { id: change.id } }))
  })
}

export async function withdrawDeliveryChange(input: { changeId: number; userId: number; orderId?: number }) {
  return db.$transaction(async tx => {
    const row = await tx.orderDeliveryChange.findFirst({ where: { id: input.changeId, requestedById: input.userId, ...(input.orderId ? { orderId: input.orderId } : {}), status: 'REQUESTED' }, select: { id: true, orderId: true, updatedAt: true } })
    if (!row) throw new StoreError('درخواست باز پیدا نشد', 404, 'CHANGE_NOT_FOUND')
    await lockOrderDispatch(tx, row.orderId)
    const changed = await tx.orderDeliveryChange.updateMany({ where: { id: row.id, requestedById: input.userId, status: 'REQUESTED', updatedAt: row.updatedAt }, data: { status: 'WITHDRAWN', openOrderKey: null } })
    if (changed.count !== 1) throw new StoreError('درخواست هم‌زمان تغییر کرده است', 409, 'CONFLICT')
    await tx.orderEvent.create({ data: { orderId: row.orderId, status: 'DELIVERY_CHANGE_WITHDRAWN', visible: true, actorId: input.userId, note: 'درخواست تغییر نشانی پس گرفته شد' } })
    return { ok: true }
  })
}
