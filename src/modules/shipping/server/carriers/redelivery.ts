import { db } from '@/platform/database/prisma'
import { requirePerm } from '@/modules/identity/server/access'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { shipmentNotice } from '@/modules/notifications/domain/shipment-notice-copy'
import { FAILED_ATTEMPT, parseRedelivery, REDELIVERY_EVENTS, RETRY_PLANNED, validRetryDay } from '@/modules/shipping/domain/redelivery'
import { ShippingError } from '@/modules/shipping/domain/shipping'
import { tehranDay } from '@/shared/time/day'
import { auditShipment, type ShipmentAudit } from './parcels'
import { lockShipmentOrders } from './consolidation'
import { orderDispatchPlan } from '@/modules/shipping/server/dispatch-plan'

export async function recordRedelivery(shipmentId: number, parcelId: number, input: Record<string, unknown>, audit: ShipmentAudit) {
  return db.$transaction(async tx => {
    const parent = await tx.shipment.findUnique({ where: { id: shipmentId }, select: { id: true, orderId: true } })
    if (!parent) throw new ShippingError('بارنامه پیدا نشد', 404)
    await lockShipmentOrders(tx, parent)
    if ((await requirePerm(audit.req, 'orders.manage', tx))?.id !== audit.actor.id) throw new ShippingError('دسترسی فعلی کافی نیست', 403)
    const now = new Date()
    const command = parseRedelivery(input)
    const previous = await tx.shipmentEvent.findUnique({ where: { requestKey: command.requestKey } })
    if (previous) {
      if (previous.shipmentId !== shipmentId || previous.parcelId !== parcelId || previous.status !== command.status
        || previous.note !== command.note || previous.retryDay !== command.retryDay) {
        throw new ShippingError('شناسهٔ این عملیات قبلاً استفاده شده است', 409, 'CONFLICT')
      }
      return
    }
    if (command.retryDay && !validRetryDay(command.retryDay, now)) throw new ShippingError('تاریخ برآورد مراجعه باید در ۳۰ روز آینده باشد', 400)
    const parcel = await tx.shipmentParcel.findFirst({ where: { id: parcelId, shipmentId } })
    if (!parcel) throw new ShippingError('بسته به این بارنامه تعلق ندارد', 404)
    const split = await orderDispatchPlan(tx, parent.orderId)
    const order = await tx.order.findFirst({
      where: { id: parent.orderId, status: 'PAID', invoice: { is: { status: 'PAID' } },
        productDelivery: { is: { status: { in: split ? ['PROCESSING', 'PACKED', 'SHIPPED'] : ['SHIPPED'] } } } },
      select: { userId: true },
    })
    if (!order || parcel.status !== 'OUT_FOR_DELIVERY') throw new ShippingError('ثبت تلاش فقط برای بستهٔ در حال توزیع در دسترس است', 409)
    if (parcel.version !== command.version) throw new ShippingError('بسته هم‌زمان تغییر کرد؛ تازه کنید', 409, 'CONFLICT')
    const last = await tx.shipmentEvent.findFirst({
      where: { shipmentId, parcelId, status: { in: REDELIVERY_EVENTS } }, orderBy: { id: 'desc' },
      select: { status: true, retryDay: true },
    })
    if (command.status === RETRY_PLANNED && !last || command.status === FAILED_ATTEMPT
      && (last?.status === FAILED_ATTEMPT || last?.retryDay && last.retryDay > tehranDay(now))) {
      throw new ShippingError('وضعیت فعلی بسته اجازهٔ ثبت این مرحله را نمی‌دهد', 409)
    }
    const claimed = await tx.shipmentParcel.updateMany({
      where: { id: parcelId, shipmentId, status: parcel.status, version: parcel.version }, data: { version: { increment: 1 } },
    })
    if (!claimed.count) throw new ShippingError('بسته هم‌زمان تغییر کرد؛ تازه کنید', 409, 'CONFLICT')
    const event = await tx.shipmentEvent.create({ data: {
      shipmentId, parcelId, requestKey: command.requestKey, status: command.status,
      note: command.note, retryDay: command.retryDay, actorId: audit.actor.id,
    } })
    await auditShipment(tx, audit, command.status === FAILED_ATTEMPT ? 'parcel.attempt' : 'parcel.reschedule', shipmentId, { parcelId, eventId: event.id })
    if (order.userId !== null) await createInboxEvent({
      userId: order.userId, kind: 'SHIPMENT_TRACKING', dedupeKey: `shipment:attempt:${event.id}`,
      titleEn: command.status === FAILED_ATTEMPT ? 'Package delivery attempt failed' : 'Estimated redelivery date recorded',
      titleFa: command.status === FAILED_ATTEMPT ? shipmentNotice.failed[0] : shipmentNotice.redelivery[0],
      bodyFa: shipmentNotice.failed[1],
      bodyEn: 'See the package tracking section of your order for details.',
      href: `/dashboard/orders/${parent.orderId}`, channels: [],
    }, tx)
  })
}
