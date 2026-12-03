import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { getStoreSettings } from '@/modules/store/server/catalog'
import { isModuleEnabled } from '@/extensions/server/modules'
import { isMixedOrder } from './scope'
import { customerOrderLineDeliveries } from '@/modules/store/server/line-delivery'

export async function notifyOrderActionRequired(tx: Prisma.TransactionClient, orderId: number, userId: number, messageId: number, ticketId: number) {
  return createInboxEvent({ userId, kind: 'STORE_ACTION_REQUIRED', dedupeKey: `store-order:${orderId}:action:${messageId}`, titleEn: 'Your order needs a reply', titleFa: `سفارش ${orderId.toLocaleString('fa-IR')} منتظر پاسخ شماست`, bodyFa: 'برای ادامهٔ انجام سفارش، پیام کارشناس را در گفت‌وگوی سفارش پاسخ دهید.', href: `/dashboard/tickets/${ticketId}`, expiresAt: new Date(Date.now() + 86400_000) }, tx)
}

/** Recheck source authority at send time, including delayed/retried SMS and handoffs. */
export async function orderConversationNoticeCurrent(event: { userId: number; kind: string; dedupeKey: string }, now = new Date()) {
  if (!['STORE_ACTION_REQUIRED', 'STORE_CUSTOMER_REPLY'].includes(event.kind)) return true
  if (!await isModuleEnabled('store')) return false
  if (event.dedupeKey.startsWith('store-secure-document:')) {
    return (await import('@/modules/store/server/secure-requests')).secureDocumentNoticeCurrent(event, now)
  }
  const secure = /^store-secure:(\d+):(request|answer)$/.exec(event.dedupeKey)
  if (secure) {
    const request = await db.orderSecureRequest.findUnique({ where: { id: Number(secure[1]) }, include: { order: { select: { id: true, userId: true, assigneeId: true, status: true, invoice: { select: { status: true } }, lines: { select: { kind: true } }, productDelivery: { select: { status: true } } } } } })
    if (!request || request.expiresAt <= now || request.order.userId === null || request.order.status !== 'PAID' || request.order.invoice?.status !== 'PAID' || request.order.assigneeId !== request.requestedById) return false
    const mixed = isMixedOrder(request.order.lines)
    const active = mixed
      ? !['CANCELLED', 'RETURNED'].includes(request.order.productDelivery?.status || '') && (await customerOrderLineDeliveries(request.order.userId!, request.order.id)).some(line => (line.mode === 'MANUAL' || line.mode === 'CODES' && line.staffFallback) && ['PENDING', 'PROCESSING', 'PARTIAL'].includes(line.status))
      : ['PENDING', 'PROCESSING'].includes(request.order.productDelivery?.status || '')
    if (!active) return false
    return secure[2] === 'request' ? request.status === 'OPEN' && request.order.userId === event.userId : request.status === 'ANSWERED' && request.requestedById === event.userId
  }
  const match = /^store-order:(\d+):(action|customer):(\d+)(:reminder)?$/.exec(event.dedupeKey)
  if (!match) return false
  const orderId = Number(match[1]), messageId = Number(match[3])
  const order = await db.order.findUnique({ where: { id: orderId }, select: { userId: true, assigneeId: true, status: true, lines: { select: { kind: true } }, productDelivery: { select: { status: true } } } })
  if (!order || order.userId === null || order.status !== 'PAID' || !['PENDING', 'PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED'].includes(order.productDelivery?.status || '')) return false
  const mixed = isMixedOrder(order.lines)
  if (mixed && !['CANCELLED', 'RETURNED'].includes(order.productDelivery?.status || '')) {
    if (!(await customerOrderLineDeliveries(order.userId!, orderId)).some(line => (line.mode === 'MANUAL' || line.mode === 'CODES' && line.staffFallback) && ['PENDING', 'PROCESSING', 'PARTIAL'].includes(line.status))) return false
  } else if (mixed || !['PENDING', 'PROCESSING', 'DELIVERED'].includes(order.productDelivery?.status || '')) return false
  const ticket = await db.ticket.findFirst({ where: { expertRequestKey: `store:${orderId}`, orderId, userId: order.userId ?? -1 }, select: { status: true, messages: { where: { internal: false }, orderBy: { id: 'desc' }, take: 1, select: { id: true, fromAdmin: true } } } })
  if (ticket?.messages[0]?.id !== messageId) return false
  return match[2] === 'action'
    ? order.userId === event.userId && ticket.status === 'PENDING' && (mixed || order.productDelivery?.status !== 'DELIVERED')
    : order.assigneeId === event.userId && !ticket.messages[0].fromAdmin
}

/** At most one reminder per new action request; old historical tickets never start a campaign. */
export async function remindWaitingOrderCustomers(limit = 50, now = new Date()) {
  if (!await isModuleEnabled('store')) return { checked: 0, queued: 0 }
  const { expertReminderMinutes } = await getStoreSettings()
  if (!expertReminderMinutes) return { checked: 0, queued: 0 }
  const cutoff = new Date(now.getTime() - expertReminderMinutes * 60_000)
  // Select unreminded intents, so historical/already-processed tickets cannot starve the next batch.
  const rows = await db.$queryRaw<{ id: number }[]>(Prisma.sql`SELECT n.id FROM "UserNotification" n
    WHERE n.kind = 'STORE_ACTION_REQUIRED' AND n."dedupeKey" LIKE 'store-order:%:action:%'
      AND n."dedupeKey" NOT LIKE '%:reminder' AND n."createdAt" <= ${cutoff}
      AND n."expiresAt" > ${now}
      AND NOT EXISTS (SELECT 1 FROM "UserNotification" r WHERE r."dedupeKey" = n."dedupeKey" || ':reminder')
    ORDER BY n.id ASC LIMIT ${Math.max(1, Math.min(200, Math.floor(limit)))}`)
  let queued = 0
  for (const row of rows) {
    const source = await db.userNotification.findUnique({ where: { id: row.id } })
    if (!source) continue
    if (!await orderConversationNoticeCurrent(source, now)) {
      await db.userNotification.updateMany({ where: { id: source.id, expiresAt: source.expiresAt }, data: { expiresAt: now } })
      continue
    }
    const orderId = Number(source.dedupeKey.split(':')[1])
    await createInboxEvent({ userId: source.userId, kind: 'STORE_ACTION_REQUIRED', dedupeKey: `${source.dedupeKey}:reminder`, titleEn: 'Order reply reminder', titleFa: `یادآوری پاسخ سفارش ${orderId.toLocaleString('fa-IR')}`, bodyFa: 'کارشناس برای ادامهٔ انجام سفارش منتظر پاسخ شماست.', href: source.href, expiresAt: new Date(now.getTime() + 86400_000) })
    queued++
  }
  return { checked: rows.length, queued }
}
