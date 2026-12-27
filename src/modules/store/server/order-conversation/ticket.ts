import type { Prisma } from '@prisma/client'
import { StoreError } from '@/modules/store/domain/store'
import { ticketWorkflowSelect } from '@/modules/support/server/ticket-workflow'

/** Only this linked ticket belongs to the source Order; no arbitrary ticket can become its conversation. */
export async function ensureOrderConversation(tx: Prisma.TransactionClient, orderId: number, userId: number, assignedToId: number | null) {
  const key = `store:${orderId}`
  const found = await tx.ticket.findUnique({ where: { expertRequestKey: key }, select: { ...ticketWorkflowSelect, userId: true, messages: { where: { internal: false }, orderBy: { id: 'desc' }, take: 1, select: { id: true } } } })
  if (found) {
    if (found.orderId !== orderId || found.userId !== userId) throw new StoreError('گفت‌وگو با سفارش مطابقت ندارد', 409)
    return found
  }
  return tx.ticket.create({ data: { expertRequestKey: key, orderId, userId, assignedToId, subject: `گفت‌وگوی سفارش ${orderId.toLocaleString('fa-IR')}`, department: 'GENERAL' }, select: { ...ticketWorkflowSelect, userId: true, messages: { where: { internal: false }, orderBy: { id: 'desc' }, take: 1, select: { id: true } } } })
}
