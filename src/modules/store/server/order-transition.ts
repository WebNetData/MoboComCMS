import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { encryptDigitalDelivery } from '@/modules/catalog/server/digital-delivery'
import { restockConsumedInventory } from '@/modules/catalog/server/inventory'
import { FULFILMENT_LABEL, StoreError, canMoveTo, isFulfilmentStatus, type FulfilmentStatus } from '@/modules/store/domain/store'
import { assertOrderDispatchReady, lockOrderDispatch } from '@/modules/store/server/packing'
import { lockOrderWork, type OrderWorkScope } from '@/modules/store/server/order-work'

const plain = (value: unknown, max: number) => String(value ?? '').replace(/[<>]/g, '').trim().slice(0, max)

/** Moves a paid order along the fulfilment workflow, with timeline entry and customer notice. */
export async function transitionOrder(input: {
  orderId: number; to: string; actorId: number | null
  trackingCode?: unknown; note?: unknown; digitalDelivery?: unknown; notify?: boolean; restock?: boolean
  sourceShipmentId?: number
  scope?: OrderWorkScope
  beforeWrite?: (tx: Prisma.TransactionClient) => Promise<void>
  commit?: (tx: Prisma.TransactionClient, result: { status: string; trackingCode: string }) => Promise<void>
}, transaction?: Prisma.TransactionClient) {
  const client = transaction || db
  const delivery = await client.productDelivery.findUnique({ where: { orderId: input.orderId }, include: { order: { select: { userId: true, status: true, product: { select: { kind: true } }, lines: { select: { kind: true } } } } } })
  if (!delivery || delivery.order.status !== 'PAID') throw new StoreError('سفارش پرداخت‌شده پیدا نشد', 404, 'ORDER_NOT_FOUND')
  const to = String(input.to) as FulfilmentStatus
  if (!isFulfilmentStatus(to) || !canMoveTo(delivery.status, to)) throw new StoreError(`تغییر وضعیت از «${FULFILMENT_LABEL[delivery.status as FulfilmentStatus] || delivery.status}» به این وضعیت مجاز نیست`, 409, 'BAD_TRANSITION')
  const trackingCode = input.trackingCode === undefined ? delivery.trackingCode : plain(input.trackingCode, 120)
  const note = plain(input.note, 1000)
  const secret = typeof input.digitalDelivery === 'string' ? input.digitalDelivery.trim() : ''
  if (secret.length > 60_000) throw new StoreError('اطلاعات تحویل دیجیتال بیش از حد طولانی است')
  const virtual = delivery.order.lines.length ? delivery.order.lines.every((line) => line.kind !== 'PHYSICAL') : delivery.order.product?.kind !== 'PHYSICAL'
  if (secret && !virtual) throw new StoreError('اطلاعات تحویل دیجیتال فقط برای سفارش‌های مجازی است')
  const encrypted = secret ? encryptDigitalDelivery(secret) : undefined
  const write = async (tx: Prisma.TransactionClient) => {
    await input.beforeWrite?.(tx)
    await lockOrderWork(tx, input.orderId, input.scope)
    if (['PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED'].includes(to)) {
      await lockOrderDispatch(tx, input.orderId)
      await (await import('@/modules/store/server/input-amendments')).assertInputAmendmentsResolved(tx, input.orderId)
      await tx.order.updateMany({ where: { id: input.orderId, storeWorkStartedAt: null }, data: { storeWorkStartedAt: new Date() } })
    }
    if (virtual && to === 'DELIVERED') {
      await (await import('@/modules/store/server/line-delivery')).prepareSingleLineCompletion(tx, input.orderId, secret, input.actorId)
      // Automatic delivery and staff commands serialize with fee proposals on the same Order.
      if (!input.scope) {
        const row = await tx.order.findUniqueOrThrow({ where: { id: input.orderId }, select: { updatedAt: true } })
        if ((await tx.order.updateMany({ where: { id: input.orderId, status: 'PAID', updatedAt: row.updatedAt }, data: { updatedAt: new Date(Math.max(Date.now(), row.updatedAt.getTime() + 1)) } })).count !== 1) throw new StoreError('سفارش هم‌زمان تغییر کرد', 409, 'CONFLICT')
      }
      await (await import('@/modules/store/server/expert-operations')).assertExpertWorkCanComplete(tx, input.orderId)
      await (await import('@/modules/store/server/order-services')).assertOrderChargesSettled(tx, input.orderId)
    }
    if (['PACKED', 'SHIPPED', 'DELIVERED'].includes(to)) await assertOrderDispatchReady(tx, input.orderId)
    if (to === 'CANCELLED') {
      await lockOrderDispatch(tx, input.orderId)
      if (virtual) {
        const { alternativeChargeBlocksClosing } = await import('@/modules/store/server/order-services')
        if (await alternativeChargeBlocksClosing(tx, input.orderId)) {
          throw new StoreError('ابتدا فاکتور مابه‌التفاوت گزینهٔ جایگزین را تعیین تکلیف کنید', 409, 'SERVICE_ALTERNATIVE_BALANCE')
        }
      } else {
        const { splitHandoffExists } = await import('@/modules/shipping/server/dispatch-plan')
        if (await splitHandoffExists(tx, input.orderId)) {
          throw new StoreError('بخشی از سفارش ارسال شده و لغو کل سفارش در دسترس نیست', 409, 'PARTIAL_DISPATCH')
        }
      }
    }
    if (!virtual && (to === 'SHIPPED' || to === 'DELIVERED')) {
      const membership = await tx.shipmentConsolidationMember.findFirst({
        where: { orderId: input.orderId, closedAt: null },
        select: { consolidation: { select: { shipmentId: true } } },
      })
      if (membership && membership.consolidation.shipmentId !== input.sourceShipmentId) {
        throw new StoreError('وضعیت ارسال مشترک را از بارنامهٔ آن تغییر دهید', 409, 'CONSOLIDATION_PENDING')
      }
      const { orderDispatchPlan } = await import('@/modules/shipping/server/dispatch-plan')
      if (await orderDispatchPlan(tx, input.orderId) && !await tx.shipment.findFirst({
        where: { id: input.sourceShipmentId ?? 0, orderId: input.orderId }, select: { id: true },
      })) {
        throw new StoreError('وضعیت ارسال این سفارش را برای هر بسته در بارنامه ثبت کنید', 409, 'DISPATCH_PARCEL_REQUIRED')
      }
    }
    if((to==='DELIVERED'||to==='SHIPPED')&&await tx.storePickup.findFirst({where:{orderId:input.orderId,status:{not:'COLLECTED'}},select:{orderId:true}}))throw new StoreError('این سفارش فقط با کد تحویل مشتری از صف تحویل حضوری بسته می‌شود',409)
    const changed = await tx.productDelivery.updateMany({
      where: { id: delivery.id, status: delivery.status },
      data: { status: to, trackingCode, ...(note ? { deliveryNote: note } : {}), ...(encrypted ? { digitalDelivery: encrypted } : {}), deliveredAt: to === 'DELIVERED' ? new Date() : to === 'RETURNED' ? delivery.deliveredAt : null },
    })
    if (changed.count !== 1) throw new StoreError('وضعیت سفارش هم‌زمان تغییر کرد؛ صفحه را تازه کنید', 409, 'CONFLICT')
    if (virtual && to === 'DELIVERED') await (await import('@/modules/store/server/expert-operations')).markExpertWorkComplete(tx, input.orderId)
    if (virtual && ['DELIVERED', 'CANCELLED', 'RETURNED'].includes(to)) await tx.orderSecureRequest.updateMany({ where: { orderId: input.orderId, status: { in: ['OPEN', 'ANSWERED'] } }, data: { status: 'CANCELLED', encryptedValue: '' } })
    await tx.orderEvent.create({ data: { orderId: input.orderId, status: to, note: note || (to === 'SHIPPED' && trackingCode ? `کد رهگیری مرسوله: ${trackingCode}` : ''), actorId: input.actorId } })
    await input.commit?.(tx, { status: to, trackingCode })
  }
  if (transaction) await write(transaction)
  else await db.$transaction(write, input.beforeWrite ? { isolationLevel: 'Serializable' } : undefined)
  if ((to === 'CANCELLED' || to === 'RETURNED') && input.restock) {
    await restockConsumedInventory(input.orderId, null, transaction)
    const lines = await client.orderLine.findMany({ where: { orderId: input.orderId, productId: { not: null } }, select: { productId: true, quantity: true } })
    for (const line of lines) await client.product.updateMany({ where: { id: line.productId!, soldCount: { gte: line.quantity } }, data: { soldCount: { decrement: line.quantity } } })
    await client.orderEvent.create({ data: { orderId: input.orderId, status: 'RESTOCK', note: 'موجودی کالاها به انبار برگشت', visible: false, actorId: input.actorId } })
  }
  if (input.notify !== false && delivery.order.userId !== null) {
    await createInboxEvent({
      userId: delivery.order.userId, kind: to === 'DELIVERED' ? 'PRODUCT_DELIVERED' : 'ORDER_STATUS', dedupeKey: `store-order:${input.orderId}:${to}`,
      titleEn: `Order #${input.orderId}: ${to.toLowerCase()}`, titleFa: `سفارش ${input.orderId.toLocaleString('fa-IR')}: ${FULFILMENT_LABEL[to]}`,
      bodyEn: trackingCode && to === 'SHIPPED' ? `Tracking code: ${trackingCode}` : 'Open your orders for details.',
      bodyFa: trackingCode && to === 'SHIPPED' ? `کد رهگیری: ${trackingCode}` : 'جزئیات را در بخش سفارش‌های من ببینید.',
      href: `/dashboard/orders/${input.orderId}`,
    }, transaction).catch((error) => { if (transaction) throw error })
  }
  return { status: to, trackingCode }
}
