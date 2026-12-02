import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { decryptDigitalDelivery } from '@/modules/catalog/server/digital-delivery'
import { readDeliveryDetails } from '@/modules/store/domain/delivery-details'
import type { OrderConversationDelivery } from '@/modules/store/domain/order-conversation'
import { VIRTUAL_ORDER } from '@/modules/store/server/staff-delivery'
import { StoreError } from '@/modules/store/domain/store'
import { readExpertOrderTicket } from '@/modules/support/server/expert-order-ticket'
import { buyerCodes } from '@/modules/store/server/digital-codes'

/** Caller authenticates the exact buyer or current holder before reading this projection. */
export async function orderConversationDelivery(orderId: number, userId: number, reader: Prisma.TransactionClient = db): Promise<OrderConversationDelivery | null> {
  const order = await reader.order.findFirst({
    where: { id: orderId, userId, status: 'PAID', ...VIRTUAL_ORDER, productDelivery: { is: { status: 'DELIVERED' } } },
    select: { productDelivery: { select: { deliveredAt: true, digitalDelivery: true, deliveryNote: true } }, deliveryFiles: { orderBy: { id: 'asc' }, select: { id: true, label: true, filename: true, sizeBytes: true } } },
  })
  if (!order?.productDelivery) return null
  const details = order.productDelivery.digitalDelivery ? readDeliveryDetails(decryptDigitalDelivery(order.productDelivery.digitalDelivery)) : null
  const codes = await buyerCodes(userId, orderId, reader)
  const items = [...(details?.items || []), ...codes.flatMap(line => line.codes.map((value, index) => ({ label: `${line.name}${line.variantName ? ` · ${line.variantName}` : ''} · کد ${(index + 1).toLocaleString('fa-IR')}`, value, secret: true }))).filter(item => !details?.items.some(existing => existing.value === item.value))]
  return {
    orderId, deliveredAt: order.productDelivery.deliveredAt?.toISOString() || null,
    items, note: codes.length && !details?.structured ? order.productDelivery.deliveryNote : details?.note || order.productDelivery.deliveryNote,
    files: order.deliveryFiles.map(file => ({ ...file, sizeBytes: file.sizeBytes.toString() })),
  }
}

export async function customerOrderConversation(orderId: number, userId: number, reader: Prisma.TransactionClient = db) {
  const order = await reader.order.findFirst({ where: { id: orderId, userId, status: 'PAID', ...VIRTUAL_ORDER }, select: { assignee: { select: { name: true } }, productDelivery: { select: { status: true } } } })
  if (!order || !order.productDelivery || ['CANCELLED', 'RETURNED'].includes(order.productDelivery.status)) throw new StoreError('سفارش در دسترس نیست', 404)
  return {
    ticket: await readExpertOrderTicket(reader, { key: `store:${orderId}`, orderId, userId }),
    delivery: await orderConversationDelivery(orderId, userId, reader),
    assigneeName: order.assignee?.name || '', status: order.productDelivery.status,
  }
}
