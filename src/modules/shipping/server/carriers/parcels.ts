import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { auditAdminStrict, type AdminAuditInput } from '@/platform/audit/server'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { shipmentNotice } from '@/modules/notifications/domain/shipment-notice-copy'
import { assertOrderDispatchReady } from '@/modules/store/server/packing'
import { transitionOrder } from '@/modules/store/server/orders'
import { canMoveTo } from '@/modules/store/domain/store'
import { ShippingError } from '@/modules/shipping/domain/shipping'
import { cleanTrackingCode, isShipmentStatus, nextShipmentStatuses, type CarrierSettings } from '@/modules/shipping/domain/carriers'
import { lockShipmentOrders } from './consolidation'
import { orderDispatchPlan } from '@/modules/shipping/server/dispatch-plan'

export type ShipmentAudit = Pick<AdminAuditInput, 'req' | 'actor'>
export const auditShipment = (tx: Prisma.TransactionClient, audit: ShipmentAudit | undefined, action: string, id: number, metadata: Record<string, unknown> = {}) => audit ? auditAdminStrict({ ...audit, action: `shipping.${action}`, targetType: 'shipment', targetId: id, metadata }, tx) : Promise.resolve()

export function parcelDrafts(input: unknown, count: number, carrier: { id: string; name: string }, trackingCode: string, settings: CarrierSettings) {
  if (input !== undefined && (!Array.isArray(input) || !input.length || input.length > 50)) throw new ShippingError('از یک تا پنجاه بسته تعریف کنید')
  const rows: unknown[] = Array.isArray(input) ? input : Array.from({ length: count }, (_, i) => ({ trackingCode: i === 0 ? trackingCode : '' }))
  const seen = new Set<string>()
  return rows.map((raw, index) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ShippingError('مشخصات بسته معتبر نیست')
    const row = raw as Record<string, unknown>
    const selected = row.carrier ? settings.carriers.find(c => c.id === row.carrier) : carrier
    if (!selected) throw new ShippingError('شرکت حمل بسته معتبر نیست')
    const code = cleanTrackingCode(row.trackingCode)
    const key = `${selected.id}:${code}`
    if (code && seen.has(key)) throw new ShippingError('برای دو بسته کد رهگیری تکراری ثبت نکنید')
    if (code) seen.add(key)
    return { position: index + 1, carrier: selected.id, carrierName: selected.name, trackingCode: code }
  })
}

/** Parent progress is a projection; only every package delivered closes fulfilment. */
export function aggregateParcelStatus(statuses: string[], previous: string) {
  if (!statuses.length) return previous
  if (statuses.every(s => s === 'DELIVERED')) return 'DELIVERED'
  if (statuses.every(s => s === 'CANCELLED')) return 'CANCELLED'
  if (statuses.every(s => s === 'RETURNED')) return 'RETURNED'
  if (previous === 'RETURNED' || previous === 'DELIVERED' && statuses.some(s => s === 'RETURNED')) return 'RETURNED'
  const progress = ['READY', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY']
  let index = Math.max(0, progress.indexOf(previous))
  for (const status of statuses) index = Math.max(index, status === 'DELIVERED' ? 2 : progress.indexOf(status))
  return progress[index]
}

export async function syncShipmentOrders(tx: Prisma.TransactionClient, shipment: { id: number; waybill: string }, ids: number[], target: 'SHIPPED' | 'DELIVERED', code: string, actorId: number, note = '') {
  let moved = false
  for (const id of ids) {
    await assertOrderDispatchReady(tx, id)
    const delivery = await tx.productDelivery.findFirst({
      where: { orderId: id, order: { status: 'PAID', ...(ids.length > 1 && {
        invoice: { status: 'PAID' }, returns: { none: { status: { in: ['REQUESTED', 'APPROVED', 'REFUNDED'] } } },
      }) } },
    })
    if (!delivery || (delivery.status !== target && !canMoveTo(delivery.status, target))) {
      throw new ShippingError('همهٔ سفارش‌های بارنامه باید در وضعیت قابل ارسال یا تحویل باشند', 409, 'CONFLICT')
    }
    if (delivery.status !== target) {
      await transitionOrder({
        orderId: id, to: target, actorId, trackingCode: code || shipment.waybill, sourceShipmentId: shipment.id, notify: ids.length === 1, note,
      }, tx)
      moved = true
    }
  }
  return moved
}

async function syncShipmentFulfilment(tx: Prisma.TransactionClient, shipment: { id: number; orderId: number; status: string; updatedAt: Date; waybill: string }, actorId: number, ids: number[], split: boolean) {
  const rows = await tx.shipmentParcel.findMany({ where: { shipmentId: shipment.id }, orderBy: { position: 'asc' } })
  const status = aggregateParcelStatus(rows.map(row => row.status), shipment.status)
  const primary = rows[0]
  if ((await tx.shipment.updateMany({ where: { id: shipment.id, status: shipment.status, updatedAt: shipment.updatedAt }, data: { status, parcels: rows.length, trackingCode: primary?.trackingCode || '', ...(rows.some(row => row.shippedAt) ? { shippedAt: rows.find(row => row.shippedAt)?.shippedAt } : {}), ...(status === 'DELIVERED' ? { deliveredAt: new Date() } : {}) } })).count !== 1) throw new ShippingError('بارنامه هم‌زمان تغییر کرد', 409, 'CONFLICT')
  const target = status === 'DELIVERED' ? 'DELIVERED' : ['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(status) ? 'SHIPPED' : ''
  const fullyDispatched = rows.every(row => ['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(row.status))
  if (target && (!split || fullyDispatched)) await syncShipmentOrders(tx, shipment, ids, target, primary?.trackingCode || '', actorId)
}

export async function updateShipmentParcel(input: { shipmentId: number; parcelId: number; version: unknown; trackingCode?: unknown; status?: unknown; note?: unknown; location?: unknown; actorId: number; audit?: ShipmentAudit }) {
  const version = Number(input.version)
  if (!Number.isSafeInteger(version) || version < 1) throw new ShippingError('نسخه بسته معتبر نیست')
  return db.$transaction(async tx => {
    const parent = await tx.shipment.findUnique({ where: { id: input.shipmentId }, select: { id: true, orderId: true } })
    if (!parent) throw new ShippingError('بارنامه پیدا نشد', 404)
    const ids = await lockShipmentOrders(tx, parent)
    const shipment = await tx.shipment.findUniqueOrThrow({ where: { id: input.shipmentId } })
    const dispatch = await orderDispatchPlan(tx, shipment.orderId)
    const row = await tx.shipmentParcel.findFirst({ where: { id: input.parcelId, shipmentId: shipment.id } })
    if (!row) throw new ShippingError('بسته به این بارنامه تعلق ندارد', 404)
    if (row.version !== version) throw new ShippingError('بسته هم‌زمان تغییر کرد؛ تازه کنید', 409, 'CONFLICT')
    const status = input.status === undefined ? row.status : String(input.status)
    if (!isShipmentStatus(status) || (status !== row.status && !nextShipmentStatuses(row.status).includes(status))) throw new ShippingError('تغییر وضعیت بسته مجاز نیست', 409, 'BAD_TRANSITION')
    if (dispatch && status !== row.status && ['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(status)) {
      const current = await tx.order.findFirst({
        where: { id: shipment.orderId, status: 'PAID', invoice: { status: 'PAID' }, returns: { none: { status: { in: ['REQUESTED', 'APPROVED', 'REFUNDED'] } } } },
        select: { id: true },
      })
      if (!current) throw new ShippingError('وضعیت پرداخت یا مرجوعی اجازهٔ ارسال بسته را نمی‌دهد', 409)
      await assertOrderDispatchReady(tx, shipment.orderId, row.position - 1)
    }
    const trackingCode = input.trackingCode === undefined ? row.trackingCode : cleanTrackingCode(input.trackingCode)
    if (trackingCode && await tx.shipmentParcel.findFirst({ where: { shipmentId: shipment.id, carrier: row.carrier, trackingCode, id: { not: row.id } }, select: { id: true } })) throw new ShippingError('این کد برای بسته دیگری ثبت شده است', 409)
    const now = new Date()
    if ((await tx.shipmentParcel.updateMany({ where: { id: row.id, shipmentId: shipment.id, version, status: row.status }, data: { status, trackingCode, version: { increment: 1 }, ...(status === 'PICKED_UP' && !row.shippedAt ? { shippedAt: now } : {}), ...(status === 'DELIVERED' ? { deliveredAt: now } : {}) } })).count !== 1) throw new ShippingError('بسته هم‌زمان تغییر کرد', 409, 'CONFLICT')
    await tx.shipmentEvent.create({ data: { shipmentId: shipment.id, parcelId: row.id, status: status === row.status ? 'CODE' : status, note: `بسته ${row.position}${trackingCode ? ` — ${row.carrierName}: ${trackingCode}` : ''}`, location: String(input.location || '').replace(/[<>]/g, '').slice(0, 80), actorId: input.actorId } })
    await syncShipmentFulfilment(tx, shipment, input.actorId, ids, !!dispatch)
    const user = await tx.order.findUniqueOrThrow({ where: { id: shipment.orderId }, select: { userId: true } })
    if (trackingCode && trackingCode !== row.trackingCode && user.userId !== null) await createInboxEvent({
      userId: user.userId, kind: 'SHIPMENT_TRACKING', dedupeKey: `shipment-parcel:${row.id}:${version + 1}`,
      titleEn: 'Package tracking updated', titleFa: shipmentNotice.updated[0],
      bodyFa: shipmentNotice.updated[1],
      bodyEn: 'See package status and tracking numbers on your order page.',
      href: `/dashboard/orders/${shipment.orderId}`,
    }, tx)
    await auditShipment(tx, input.audit, 'parcel.update', shipment.id, { parcelId: row.id, version, status })
    return tx.shipmentParcel.findUniqueOrThrow({ where: { id: row.id } })
  })
}
