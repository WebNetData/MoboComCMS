import type { Prisma } from '@prisma/client'
import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { auditAdminStrict } from '@/platform/audit/server'
import { StoreError } from '@/modules/store/domain/store'
import { containsExpertSecret } from '@/modules/support/domain/expert-order-ticket'
import { richTextToPlain, sanitizeMessage } from '@/shared/content/sanitize'
import { VIRTUAL_ORDER } from '@/modules/store/server/staff-delivery'
import { lockOrderWork } from '@/modules/store/server/order-work'
import { ensureOrderConversation, notifyOrderCustomerReply } from '@/modules/store/server/order-conversation'
import { persistTicketReply } from '@/modules/support/server/ticket-reply'
import { notifyTicketReply } from '@/modules/support/server/ticket-reply'

export type ServiceActor = { id: number; email: string }
export const identifier = (value: unknown) => { const id = Number(value); if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw new StoreError('شناسه معتبر نیست'); return id }
export const revision = (value: unknown) => identifier(value)
export function safeText(value: unknown, limit: number, required = true) {
  if (typeof value !== 'string' || value.length > limit) throw new StoreError('متن معتبر نیست یا بیش از حد طولانی است')
  const text = richTextToPlain(sanitizeMessage(value), limit).trim()
  if ((required && !text) || containsExpertSecret(text)) throw new StoreError('فقط توضیح غیرحساس بنویسید؛ رمز و کد را در قسمت امن ثبت کنید')
  return text
}
export async function source(tx: Prisma.TransactionClient, orderId: number, actor: ServiceActor, staff: boolean, lock = true) {
  if (staff && lock) await lockOrderWork(tx, orderId, { actorId: actor.id, manager: false })
  const order = await tx.order.findFirst({ where: { id: orderId, status: 'PAID', ...VIRTUAL_ORDER, ...(staff ? { assigneeId: actor.id } : { userId: actor.id }), productDelivery: { is: { status: { in: ['PENDING', 'PROCESSING', 'DELIVERED'] } } } }, include: { productDelivery: true, expertWork: true } })
  if (!order || order.userId === null) throw new StoreError('سفارش در دسترس نیست', 404)
  if (!staff && lock && (await tx.order.updateMany({ where: { id: orderId, userId: actor.id, status: 'PAID', updatedAt: order.updatedAt }, data: { updatedAt: new Date(Math.max(Date.now(), order.updatedAt.getTime() + 1)) } })).count !== 1) throw new StoreError('سفارش هم‌زمان تغییر کرد', 409)
  return { ...order, userId: order.userId }
}
export async function serviceMessage(tx: Prisma.TransactionClient, orderId: number, actor: ServiceActor, staff: boolean, message: string) {
  const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { userId: true, assigneeId: true } })
  if (order.userId === null) throw new StoreError('خریدار سفارش در دسترس نیست', 409)
  const ticket = await ensureOrderConversation(tx, orderId, order.userId, order.assigneeId)
  const messageId = await persistTicketReply(tx, ticket, actor.id, { message: sanitizeMessage(message), staffReply: staff, internal: false, responseRequired: false })
  if (!messageId) throw new StoreError('گفت‌وگو هم‌زمان تغییر کرد', 409)
  if (staff) await notifyTicketReply(ticket.id, order.userId, messageId, tx)
  else await notifyOrderCustomerReply(tx, orderId, order.assigneeId, messageId)
}
export const serviceAudit = (tx: Prisma.TransactionClient, req: NextRequest, actor: ServiceActor, orderId: number, action: string, metadata: Record<string, unknown>) => auditAdminStrict({ req, actor, action: `store.service.${action}`, targetType: 'order', targetId: orderId, metadata }, tx)
export { db, StoreError }
