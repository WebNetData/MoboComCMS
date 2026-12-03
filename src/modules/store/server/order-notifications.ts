import type { Prisma } from '@prisma/client'
import { isModuleEnabled } from '@/extensions/server/modules'
import { ORDER_CONVERSATION_SCOPE } from '@/modules/store/server/order-conversation/scope'
import { normalizeStoreSettings } from '@/modules/store/domain/store'
import { readJsonSetting } from '@/modules/settings/server'

/** Exact primary-thread owner, never a nullable orderId or notification prefix alone. */
export async function ordinaryStoreReplySource(tx: Prisma.TransactionClient, orderId: number, userId: number, keys: string[]) {
  if (!await isModuleEnabled('store', tx)) return null
  const order = await tx.order.findFirst({ where: { id: orderId, userId, status: 'PAID', ...ORDER_CONVERSATION_SCOPE, invoice: { is: { userId, status: 'PAID' } }, user: { is: { status: 'ACTIVE', erasedAt: null } }, productDelivery: { is: { status: { notIn: ['CANCELLED','RETURNED'] } } } }, select: { id: true } })
  if (!order) return null
  const ticket = await tx.ticket.findUnique({ where: { expertRequestKey: `store:${orderId}` }, select: { id: true, orderId: true, userId: true, storePrimaryTicketId: true } })
  if (!ticket || ticket.orderId !== orderId || ticket.userId !== userId || ticket.storePrimaryTicketId !== null) return null
  const ids = keys.flatMap(key => { const match = /^ticket:(\d+):reply:(\d+)$/.exec(key); return match && Number(match[1]) === ticket.id ? [Number(match[2])] : [] })
  if (!ids.length || !await tx.ticketMessage.count({ where: { ticketId: ticket.id, id: { in: ids }, internal: false, fromAdmin: true, body: { not: '' } } })) return null
  return { ticketId: ticket.id }
}

export async function ordinaryStoreReplyPolicy(tx: Prisma.TransactionClient, ticketId: number, userId: number, messageId: number) {
  const ticket = await tx.ticket.findUnique({ where: { id: ticketId }, select: { userId: true, orderId: true, expertRequestKey: true } })
  if (!ticket?.orderId || ticket.userId !== userId || ticket.expertRequestKey !== `store:${ticket.orderId}`) return null
  if (!await ordinaryStoreReplySource(tx, ticket.orderId, userId, [`ticket:${ticketId}:reply:${messageId}`])) return null
  const settings = normalizeStoreSettings(await readJsonSetting('store.merchandising.v1', tx))
  return { ...(settings.ordinarySmsWindowSeconds ? { smsCoalesce: { key: `store-order:${ticket.orderId}`, seconds: settings.ordinarySmsWindowSeconds } } : {}) }
}
