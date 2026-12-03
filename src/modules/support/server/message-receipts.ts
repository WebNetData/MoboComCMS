import type { Prisma } from '@prisma/client'
import { smsCopyDetails } from '@/modules/notifications/server/inbox'

/** Called only after the Store owner has locked/authorized the paid source order. */
export async function markOrderMessagesViewed(tx: Prisma.TransactionClient, context: { orderId: number; userId: number }, staffViewer: boolean, ids: number[]) {
  const where = { id: { in: ids }, internal: false, fromAdmin: !staffViewer, ticket: { is: { userId: context.userId, orderId: context.orderId, expertRequestKey: `store:${context.orderId}` } } }
  if (await tx.ticketMessage.count({ where }) !== ids.length) return null
  const now = new Date()
  await tx.ticketMessage.updateMany({ where: { ...where, recipientViewedAt: null }, data: { recipientViewedAt: now } })
  return tx.ticketMessage.findMany({ where, select: { id: true, recipientViewedAt: true } })
}

/** Public message metadata only; inbox readAt is deliberately not a conversation receipt. */
export async function orderMessageReceipts(tx: Prisma.TransactionClient, context: { orderId: number; userId: number; ticketId: number }, messages: { id: number; fromAdmin: boolean; recipientViewedAt: Date | null }[]) {
  const keys = messages.filter(message => message.fromAdmin).flatMap(message => [`store-order:${context.orderId}:action:${message.id}`, `ticket:${context.ticketId}:reply:${message.id}`])
  const copies = await smsCopyDetails(tx, context.userId, keys)
  return new Map(messages.map(message => {
    const copy = copies.get(`store-order:${context.orderId}:action:${message.id}`) || copies.get(`ticket:${context.ticketId}:reply:${message.id}`)
    return [message.id, { viewedAt: message.recipientViewedAt?.toISOString() || null, ...(message.fromAdmin ? { sms: copy?.status || 'UNKNOWN' as const, ...(copy?.grouped ? { smsGrouped: true } : {}) } : {}) }]
  }))
}
