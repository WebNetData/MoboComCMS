import type { Prisma } from '@prisma/client'
import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { auditAdminStrict } from '@/platform/audit/server'
import { composeDeliveryDetails, DeliveryDetailsError } from '@/modules/store/domain/delivery-details'
import { StoreError } from '@/modules/store/domain/store'
import { decryptDigitalDelivery, digitalFingerprint } from '@/modules/catalog/server/digital-delivery'
import { ORDER_CONVERSATION_SCOPE, isMixedOrder } from './scope'
import { lockOrderWork } from '@/modules/store/server/order-work'
import { transitionOrder } from '@/modules/store/server/orders'
import { ticketWorkflowSelect } from '@/modules/support/server/ticket-workflow'
import { persistTicketReply } from '@/modules/support/server/ticket-reply'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { customerOrderConversation } from './read'

type Actor = { id: number; email: string }
const versionOf = (input: unknown) => input === null ? null : Number.isSafeInteger(input) && Number(input) > 0 ? Number(input) : undefined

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

export async function completeExpertOrder(req: NextRequest, actor: Actor, orderId: number, input: Record<string, unknown>) {
  if (typeof input.requestKey !== 'string' || !/^[a-f0-9-]{36}$/i.test(input.requestKey)) throw new StoreError('شناسهٔ ثبت نتیجه معتبر نیست')
  const requestKey = input.requestKey
  const version = versionOf(input.version)
  if (version === undefined) throw new StoreError('نسخهٔ گفت‌وگو معتبر نیست')
  const details = input.details && typeof input.details === 'object' && !Array.isArray(input.details) ? input.details as { items?: unknown; note?: unknown } : {}
  let secret = ''
  if (Array.isArray(details.items) && details.items.length || typeof details.note === 'string' && details.note.trim()) {
    try { secret = composeDeliveryDetails(details) } catch (error) { if (error instanceof DeliveryDetailsError) throw new StoreError(error.message); throw error }
  }
  return db.$transaction(async tx => {
    await lockOrderWork(tx, orderId, { actorId: actor.id, manager: false })
    const order = await tx.order.findFirst({ where: { id: orderId, userId: { not: null }, status: 'PAID', ...ORDER_CONVERSATION_SCOPE }, select: { userId: true, lines: { select: { kind: true } }, productDelivery: true, deliveryFiles: { where: { deliveryVersion: null }, orderBy: { id: 'asc' }, select: { id: true, sha256: true } } } })
    if (!order?.productDelivery || order.userId === null) throw new StoreError('سفارش قابل تحویل پیدا نشد', 404)
    if (isMixedOrder(order.lines)) throw new StoreError('برای تکمیل سفارش ترکیبی، هر محصول مجازی را از بخش تحویل همان ردیف تکمیل کنید', 409, 'LINE_DELIVERY_REQUIRED')
    if (!secret && !order.deliveryFiles.length) throw new StoreError('توضیح انجام خدمت، اطلاعات تحویل یا دست‌کم یک فایل را ثبت کنید')
    const hash = digitalFingerprint(JSON.stringify({ secret, files: order.deliveryFiles }))
    if (order.productDelivery.completionKey === input.requestKey) {
      if (order.productDelivery.completionHash !== hash || order.productDelivery.status !== 'DELIVERED') throw new StoreError('این ثبت با اطلاعات دیگری انجام شده است', 409)
      return customerOrderConversation(orderId, order.userId, tx)
    }
    if (!['PENDING', 'PROCESSING'].includes(order.productDelivery.status)) throw new StoreError('رسیدگی این سفارش پایان یافته است', 409)
    const ticket = await ensureOrderConversation(tx, orderId, order.userId, actor.id)
    if ((ticket.messages[0]?.id ?? null) !== version) throw new StoreError('پیام تازه‌ای رسیده است؛ گفت‌وگو را تازه کنید', 409)
    // Keep an automatic code allocation already frozen on this order; manual completion cannot lose those codes.
    if (!secret && order.productDelivery.digitalDelivery) secret = decryptDigitalDelivery(order.productDelivery.digitalDelivery)
    await transitionOrder({ orderId, to: 'DELIVERED', actorId: actor.id, digitalDelivery: secret || undefined, notify: true, scope: { actorId: actor.id, manager: false } }, tx)
    if (!(await tx.productDelivery.updateMany({ where: { id: order.productDelivery.id, status: 'DELIVERED', completionKey: null }, data: { completionKey: requestKey, completionHash: hash } })).count) throw new StoreError('نتیجه هم‌زمان ثبت شد؛ صفحه را تازه کنید', 409)
    const message = 'نتیجهٔ سفارش ثبت شد و سفارش انجام شد. فایل‌ها و اطلاعات تحویل در کارت نتیجهٔ همین گفت‌وگو در دسترس است. تأیید دریافت لازم نیست.'
    if (!await persistTicketReply(tx, ticket, actor.id, { message, staffReply: true, internal: false, close: true })) throw new StoreError('گفت‌وگو هم‌زمان تغییر کرد؛ دوباره تلاش کنید', 409)
    await auditAdminStrict({ req, actor, action: 'store.order.complete', targetType: 'order', targetId: orderId, metadata: { ticketId: ticket.id, files: order.deliveryFiles.length, fields: Array.isArray(details.items) ? details.items.length : 0 } }, tx)
    return customerOrderConversation(orderId, order.userId, tx)
  })
}

export async function notifyOrderCustomerReply(tx: Prisma.TransactionClient, orderId: number, assigneeId: number | null, messageId: number) {
  if (assigneeId === null) return
  await createInboxEvent({ userId: assigneeId, kind: 'STORE_CUSTOMER_REPLY', dedupeKey: `store-order:${orderId}:customer:${messageId}`, titleEn: 'Customer replied', titleFa: `پاسخ مشتری سفارش ${orderId.toLocaleString('fa-IR')}`, bodyFa: 'مشتری پاسخ داد؛ گفت‌وگوی سفارش را بررسی کنید.', href: `/admin/store/orders/${orderId}` }, tx)
}
