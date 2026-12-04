import type { Prisma } from '@prisma/client'
import { richTextToPlain, sanitizeMessage } from '@/shared/content/sanitize'
import { EXPERT_AUTHENTICATION_REQUEST, EXPERT_TICKET_SECURITY, type ExpertOrderTicket } from '@/modules/support/domain/expert-order-ticket'
import { notifyTicketReply, persistTicketReply } from '@/modules/support/server/ticket-reply'
import { ticketWorkflowSelect } from '@/modules/support/server/ticket-workflow'
import { orderMessageReceipts } from '@/modules/support/server/message-receipts'
import { recordExpertWorkWait } from '@/modules/support/server/expert-work-wait'
import { ticketAttachmentRows, type TicketFile } from '@/modules/support/server/ticket-attachments'
import { notifyOrderActionRequired } from '@/modules/store/server/order-conversation-events'

type TicketReader = Pick<Prisma.TransactionClient, 'ticket'>
type Context = { key: `store:${number}` | `form:${number}`; orderId: number; userId: number; productId?: number }
type Input = { purpose?: unknown; message?: unknown; version?: unknown; files?: TicketFile[] }

export class ExpertOrderTicketError extends Error {
  constructor(message: string, readonly status = 400) { super(message) }
}

function where(context: Context) {
  return { expertRequestKey: context.key, userId: context.userId, orderId: context.orderId }
}

export async function readExpertOrderTicket(client: Prisma.TransactionClient, context: Context): Promise<ExpertOrderTicket | null> {
  const ticket = await client.ticket.findUnique({
    where: where(context),
    select: {
      id: true, status: true,
      messages: { where: { internal: false }, orderBy: { id: 'desc' }, take: 100, select: { id: true, fromAdmin: true, body: true, createdAt: true, attachments: true, recipientViewedAt: true } },
    },
  })
  if (!ticket) return null
  const receipts = context.key.startsWith('store:') ? await orderMessageReceipts(client, { ...context, ticketId: ticket.id }, ticket.messages) : null
  return {
    id: ticket.id, status: ticket.status, version: ticket.messages[0]?.id ?? null,
    messages: ticket.messages.reverse().map(({ id, fromAdmin, body, createdAt, attachments }) => ({ id, ...(receipts ? { receipt: receipts.get(id) } : {}), staff: fromAdmin, text: richTextToPlain(body, 4000), createdAt: createdAt.toISOString(), attachments: attachments.map(file => ({ id: file.id, name: file.originalName, mimeType: file.mimeType, size: file.size, url: `/api/tickets/${ticket.id}/attachments/${file.id}` })) })),
  }
}

/** An open expert conversation follows a source assignment. Independently assigned support work stays with Support. */
export async function handoffExpertOrderTicket(tx: Prisma.TransactionClient, context: Context, previous: number | null, next: number | null) {
  if (previous === next) return
  await tx.ticket.updateMany({
    where: { ...where(context), status: { not: 'CLOSED' }, assignedToId: previous },
    data: { assignedToId: next },
  })
}

/** Customer summaries reveal only the workflow state and link of the exact conversation. */
export async function findExpertOrderTicketStates(client: TicketReader, userId: number, work: Pick<Context, 'key' | 'orderId'>[]) {
  if (!work.length) return new Map<string, { id: number; status: string }>()
  const orders = new Map<string, number>(work.map(item => [item.key, item.orderId]))
  const found = await client.ticket.findMany({
    where: { userId, expertRequestKey: { in: [...orders.keys()] } },
    select: { expertRequestKey: true, orderId: true, id: true, status: true },
  })
  return new Map(found.flatMap(({ expertRequestKey, orderId, id, status }) =>
    expertRequestKey && orderId !== null && orders.get(expertRequestKey) === orderId
      ? [[expertRequestKey, { id, status }] as const] : []))
}

function prepareMessage(input: Input) {
  if (input.purpose === 'verification') return sanitizeMessage(`${EXPERT_AUTHENTICATION_REQUEST}\n\n${EXPERT_TICKET_SECURITY}`)
  if (!['detail', 'message'].includes(String(input.purpose)) || typeof input.message !== 'string') throw new ExpertOrderTicketError('نوع درخواست را انتخاب کنید.')
  const message = input.message.trim()
  if (!message || message.length > 1500) throw new ExpertOrderTicketError('متن پیام باید از ۱ تا ۱۵۰۰ نویسه باشد.')
  const plain = richTextToPlain(sanitizeMessage(message), 1500)
  if (!plain || /(?:\b(?:password|passcode|otp|2fa|mfa|verification code|login code|recovery code)\b|پسورد|گذرواژه|رمز\s*(?:عبور|یک[\s‌-]*بار)|کد\s+(?:ورود|ت[اأ]یید|بازیابی|دومرحله))/iu.test(plain)) {
    throw new ExpertOrderTicketError('در تیکت فقط جزئیات غیرحساس بنویسید. برای تأیید ورود، گزینهٔ «تأیید در سرویس اصلی» را انتخاب کنید.')
  }
  return sanitizeMessage(`${plain}\n\n${EXPERT_TICKET_SECURITY}`)
}

/** Caller must claim and authorize the paid work source in this transaction. */
export async function writeExpertOrderTicket(tx: Prisma.TransactionClient, context: Context, actorId: number, input: Input) {
  const store = context.key.startsWith('store:')
  if (!store && (input.purpose === 'message' || input.files?.length)) throw new ExpertOrderTicketError('نوع درخواست پشتیبانی نمی‌شود')
  const responseRequired = input.purpose !== 'message'
  if (store && responseRequired && await tx.productDelivery.count({ where: { orderId: context.orderId, status: 'DELIVERED' } })) throw new ExpertOrderTicketError('رسیدگی این سفارش پایان یافته است', 409)
  const message = prepareMessage(input)
  const version = input.version === null ? null : typeof input.version === 'number' && Number.isSafeInteger(input.version) && input.version > 0 ? input.version : undefined
  if (version === undefined) throw new ExpertOrderTicketError('نسخهٔ پیام معتبر نیست.')
  const existing = await tx.ticket.findUnique({
    where: where(context),
    select: { ...ticketWorkflowSelect, userId: true, messages: { where: { internal: false }, orderBy: { id: 'desc' }, take: 1, select: { id: true } } },
  })
  if (existing) {
    // A repeated open after a lost response returns the original thread.
    if (version === null && existing.messages.length) return { id: existing.id, created: false, sent: false }
    if (existing.status === 'CLOSED' && (!store || responseRequired)) throw new ExpertOrderTicketError('این گفت‌وگو بسته شده است.', 409)
    if ((existing.messages[0]?.id ?? null) !== version) throw new ExpertOrderTicketError('پیام تازه‌ای ثبت شده است. گفت‌وگو را دوباره بارگیری کنید.', 409)
    const messageId = await persistTicketReply(tx, existing, actorId, { message, staffReply: true, internal: false, responseRequired, files: input.files })
    if (!messageId) throw new ExpertOrderTicketError('گفت‌وگو تغییر کرد. دوباره تلاش کنید.', 409)
    if (store && responseRequired) await notifyOrderActionRequired(tx, context.orderId, existing.userId, messageId, existing.id)
    else await notifyTicketReply(existing.id, existing.userId, messageId, tx)
    return { id: existing.id, created: false, sent: true }
  }
  if (version !== null) throw new ExpertOrderTicketError('گفت‌وگو در دسترس نیست. صفحه را تازه کنید.', 409)
  const customer = await tx.user.findFirst({ where: { id: context.userId, status: 'ACTIVE', erasedAt: null }, select: { id: true } })
  if (!customer) throw new ExpertOrderTicketError('حساب مشتری فعال نیست.', 409)
  const now = new Date()
  const ticket = await tx.ticket.create({
    data: {
      expertRequestKey: context.key, userId: context.userId, orderId: context.orderId, productId: context.productId,
      subject: `پیگیری سفارش ${context.orderId.toLocaleString('fa-IR')}`, department: 'GENERAL', priority: 'normal', status: responseRequired ? 'PENDING' : 'OPEN',
      assignedToId: actorId, firstResponseAt: now, lastStaffAt: now,
      messages: { create: { userId: actorId, fromAdmin: true, body: message, ...(input.files?.length ? { attachments: { create: ticketAttachmentRows(input.files) } } : {}) } },
    },
    select: { id: true, messages: { select: { id: true }, take: 1 } },
  })
  if (responseRequired) await recordExpertWorkWait(tx, { id: ticket.id, status: 'OPEN', lastStaffAt: null, expertRequestKey: context.key, orderId: context.orderId }, 'PENDING', now, actorId)
  if (store && responseRequired) await notifyOrderActionRequired(tx, context.orderId, context.userId, ticket.messages[0].id, ticket.id)
  else await notifyTicketReply(ticket.id, context.userId, ticket.messages[0].id, tx)
  return { id: ticket.id, created: true, sent: true }
}
