import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { decryptDigitalDelivery } from '@/modules/catalog/server/digital-delivery'
import { readDeliveryDetails } from '@/modules/store/domain/delivery-details'
import type { OrderConversationDelivery } from '@/modules/store/domain/order-conversation'
import { ORDER_CONVERSATION_SCOPE, isMixedOrder } from './scope'
import { StoreError } from '@/modules/store/domain/store'
import { readExpertOrderTicket } from '@/modules/support/server/expert-order-ticket'
import { customerOrderLineDeliveries } from '@/modules/store/server/line-delivery'
import { buyerCodes } from '@/modules/store/server/digital-codes'
import { orderHasPendingCodeRecall } from '@/modules/store/server/code-batches'

/** Caller authenticates the exact buyer or current holder before reading this projection. */
export async function orderConversationDelivery(orderId: number, userId: number, reader: Prisma.TransactionClient = db): Promise<OrderConversationDelivery | null> {
  const order = await reader.order.findFirst({
    where: { id: orderId, userId, status: 'PAID', invoice: { is: { status: 'PAID' } }, ...ORDER_CONVERSATION_SCOPE, productDelivery: { is: { status: 'DELIVERED' } } },
    select: { lines: { select: { kind: true, deliveryMode: true, delivery: { select: { id: true } } } }, productDelivery: { select: { deliveredAt: true, digitalDelivery: true, deliveryNote: true } }, deliveryFiles: { where: { deliveryVersion: null, recalledAt: null }, orderBy: { id: 'asc' }, select: { id: true, label: true, filename: true, sizeBytes: true } }, returns: { where: { status: 'REFUNDED' }, select: { id: true } } },
  })
  // The aggregate delivery on a mixed order belongs to its physical workflow;
  // per-line virtual results are exposed by the purchase library instead.
  if (!order?.productDelivery || isMixedOrder(order.lines)) return null
  // Pre-line orders and legacy multi-line orders had one deliberate shared
  // result. Preserve that order-level view for the exact buyer, but never
  // fan it out to the per-line library; refunds close the old shared view.
  const legacyShared = (order.lines.length === 0 || order.lines.length > 1 && order.lines.every(line => !line.deliveryMode && !line.delivery)) && order.returns.length === 0
  if (legacyShared) {
    const hideAggregate = await orderHasPendingCodeRecall(orderId, reader)
    const details = !hideAggregate && order.productDelivery.digitalDelivery ? readDeliveryDetails(decryptDigitalDelivery(order.productDelivery.digitalDelivery)) : null
    const codes = await buyerCodes(userId, orderId, reader)
    const items = [...(details?.items || []), ...codes.flatMap(line => line.codes.map((value, index) => ({ label: `${line.name}${line.variantName ? ` · ${line.variantName}` : ''} · کد ${(index + 1).toLocaleString('fa-IR')}`, value, secret: true }))).filter(item => !details?.items.some(existing => existing.value === item.value))]
    return { orderId, deliveredAt: order.productDelivery.deliveredAt?.toISOString() || null, items,
      note: codes.length && !details?.structured ? order.productDelivery.deliveryNote : details?.note || order.productDelivery.deliveryNote,
      files: order.deliveryFiles.map(file => ({ ...file, sizeBytes: file.sizeBytes.toString() })) }
  }
  // The canonical line projection checks invoice, returns, expiry and erasure
  // before decrypting; it also avoids broadcasting a legacy shared result.
  const lines = await customerOrderLineDeliveries(userId, orderId, true, reader)
  const items = lines.filter(line => line.canAccess).flatMap(line => [
    ...(line.details?.items || []),
    ...line.codes.map((value, index) => ({ label: `${line.name}${line.variantName ? ` · ${line.variantName}` : ''} · کد ${(index + 1).toLocaleString('fa-IR')}`, value, secret: true })),
  ])
  const files = lines.filter(line => line.canAccess).flatMap(line => line.files.map(({ id, label, filename, sizeBytes }) => ({ id, label, filename, sizeBytes })))
  const readable = lines.some(line => line.canAccess && !line.legacyShared)
  const note = lines.find(line => line.canAccess && !line.legacyShared && line.details?.note)?.details?.note || (readable ? order.productDelivery.deliveryNote : '')
  return {
    orderId, deliveredAt: order.productDelivery.deliveredAt?.toISOString() || null,
    items, note,
    files,
  }
}

export async function customerOrderConversation(orderId: number, userId: number, reader: Prisma.TransactionClient = db) {
  const order = await reader.order.findFirst({ where: { id: orderId, userId, status: 'PAID', ...ORDER_CONVERSATION_SCOPE }, select: { assignee: { select: { name: true } }, productDelivery: { select: { status: true } } } })
  if (!order || !order.productDelivery || ['CANCELLED', 'RETURNED'].includes(order.productDelivery.status)) throw new StoreError('سفارش در دسترس نیست', 404)
  return {
    ticket: await readExpertOrderTicket(reader, { key: `store:${orderId}`, orderId, userId }),
    delivery: await orderConversationDelivery(orderId, userId, reader),
    assigneeName: order.assignee?.name || '', status: order.productDelivery.status,
  }
}
