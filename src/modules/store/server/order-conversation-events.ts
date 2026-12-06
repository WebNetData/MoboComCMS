import type { Prisma } from '@prisma/client'
import { createInboxEvent } from '@/modules/notifications/server/inbox'

/** Record conversation notices inside the caller's existing ticket transaction. */
export async function notifyOrderActionRequired(tx: Prisma.TransactionClient, orderId: number, userId: number, messageId: number, ticketId: number) {
  return createInboxEvent({ userId, kind: 'STORE_ACTION_REQUIRED', dedupeKey: `store-order:${orderId}:action:${messageId}`, titleEn: 'Your order needs a reply', titleFa: `سفارش ${orderId.toLocaleString('fa-IR')} منتظر پاسخ شماست`, bodyFa: 'برای ادامهٔ انجام سفارش، پیام کارشناس را در گفت‌وگوی سفارش پاسخ دهید.', href: `/dashboard/tickets/${ticketId}`, expiresAt: new Date(Date.now() + 86400_000) }, tx)
}

export async function notifyOrderCustomerReply(tx: Prisma.TransactionClient, orderId: number, assigneeId: number | null, messageId: number) {
  if (assigneeId === null) return
  await createInboxEvent({ userId: assigneeId, kind: 'STORE_CUSTOMER_REPLY', dedupeKey: `store-order:${orderId}:customer:${messageId}`, titleEn: 'Customer replied', titleFa: `پاسخ مشتری سفارش ${orderId.toLocaleString('fa-IR')}`, bodyFa: 'مشتری پاسخ داد؛ گفت‌وگوی سفارش را بررسی کنید.', href: `/admin/store/orders/${orderId}` }, tx)
}
