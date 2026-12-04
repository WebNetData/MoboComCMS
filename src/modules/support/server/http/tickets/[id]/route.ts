import { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { err, ok } from '@/platform/http/response'
import { requireUser, requirePerm } from '@/modules/identity/server/access'
import { sanitizeMessage, richTextToPlain, renderMessage } from '@/shared/content/sanitize'
import { HELD_BY_ANOTHER, canHandleTicket, heldByAnother } from '@/modules/support/server/department-access'
import { parseFields } from '@/modules/support/domain/department-config'
import { safeHappLink } from '@/modules/subscriptions/server/happ-protocol'
import { parseTicketSubmission, removeTicketFiles, saveTicketFiles, TicketUploadError } from '@/modules/support/server/ticket-attachments'
import { pictureOf } from '@/modules/identity/domain/picture'
import { TICKET_CHANGED, ticketWorkflowSelect } from '@/modules/support/server/ticket-workflow'
import { readTicketService } from '@/modules/support/domain/ticket-service'
import { notifyTicketReply, persistTicketReply } from '@/modules/support/server/ticket-reply'
import { notifyOrderCustomerReply } from '@/modules/store/server/order-conversation-events'
import { isModuleEnabled } from '@/extensions/server/modules'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { orderMessageReceipts } from '@/modules/support/server/message-receipts'
import { containsExpertSecret } from '@/modules/support/domain/expert-order-ticket'

export async function GET(req: NextRequest, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise
  const user = await requireUser(req)
  if (!user) return err('unauthorized', 401)
  const id = Number(params.id)
  if (!Number.isSafeInteger(id) || id <= 0) return err('invalid ticket id', 400)
  const ticket = await db.ticket.findUnique({ where: { id }, include: { user: { select: { name: true, email: true, telegramPhoto: true, userProfile: { select: { avatar: true } } } }, subscription: { select: { username: true, subToken: true } }, storeWarrantyDevice: { select: { id: true, serial: true, imei: true, warrantyStartsAt: true, warrantyEndsAt: true, provider: true, conditions: true, orderLine: { select: { orderId: true, name: true, variantName: true } } } }, order: { select: { id: true, status: true, createdAt: true, currency: true, totalAmount: true, lines: { orderBy: { line: 'asc' }, select: { line: true, name: true, variantName: true, quantity: true } } } }, messages: { orderBy: { createdAt: 'asc' }, include: { attachments: true } } } })
  if (!ticket) return err('not found', 404)
  const staffView = user.role === 'ADMIN' && req.nextUrl.searchParams.get('asCustomer') !== '1'
  const storeContext = ticket.orderId !== null && ticket.expertRequestKey === `store:${ticket.orderId}`
  if (storeContext) {
    if (!await isModuleEnabled('store')) return err('not found', 404)
    if (staffView && (!await requirePerm(req, 'orders.manage') && !await requirePerm(req, 'store.orders.handle') || !await db.order.count({ where: { id: ticket.orderId!, userId: ticket.userId, assigneeId: user.id, status: 'PAID' } }))) return err('forbidden', 403)
  }
  if (staffView) {
    if (!await requirePerm(req, 'tickets.handle') || !await canHandleTicket(user, ticket.department)) return err('forbidden', 403)
  } else if (ticket.userId !== user.id) return err('forbidden', 403)
  const departmentConfig = await db.ticketDepartment.findUnique({ where: { slug: ticket.department }, select: { nameFa: true, nameEn: true, fields: true } })
  const payLinkAllowed = ticket.payPaymentId && (staffView
    ? Boolean(await requirePerm(req, 'mobocom-pay.manage'))
    : Boolean(await db.payPayment.count({ where: { id: ticket.payPaymentId, payerAccountId: user.id } })))
  const receipts = storeContext ? await orderMessageReceipts(db, { orderId: ticket.orderId!, userId: ticket.userId, ticketId: ticket.id }, ticket.messages.filter(message => !message.internal)) : null
  const response = ok({
    id: ticket.id,
    subject: ticket.subject,
    status: ticket.status,
    priority: ticket.priority,
    department: ticket.department,
    departmentName: departmentConfig ? { fa: departmentConfig.nameFa, en: departmentConfig.nameEn } : { fa: ticket.department, en: ticket.department },
    departmentFields: parseFields(departmentConfig?.fields || '[]'),
    productId: ticket.productId,
    linkedFollowup: ticket.storePrimaryTicketId !== null,
    storeFollowup: ticket.storePrimaryTicketId === null ? null : await (await import('@/modules/store/server/followup-links')).linkedFollowupContext(req, ticket, user, staffView),
    expertRequest: ticket.expertRequestKey?.startsWith('form:') ? 'form' : ticket.expertRequestKey?.startsWith('store:') ? 'store' : null,
    serviceContext: readTicketService(ticket.serviceContext),
    payContext: payLinkAllowed ? {
      paymentUrl: staffView ? '/admin/mobocom-pay/payments?payment=' + ticket.payPaymentId : '/pay/' + ticket.payPaymentId,
      receiptId: ticket.appealedPayReceiptId,
    } : null,
    order: ticket.order ? { id: ticket.order.id, status: ticket.order.status, createdAt: ticket.order.createdAt, currency: ticket.order.currency, totalAmount: ticket.order.totalAmount, lines: ticket.order.lines.map(line => ({ line: line.line, name: line.name, variantName: line.variantName, quantity: line.quantity })) } : null,
    customFields: JSON.parse(ticket.customFields || '{}'),
    userId: ticket.userId,
    user: ticket.user.email,
    userName: ticket.user.name,
    userAvatar: pictureOf(ticket.user),
    updatedAt: ticket.updatedAt,
    subscriptionId: ticket.subscriptionId,
    subscriptionUsername: ticket.subscriptionUsername || ticket.subscription?.username || '',
    subscriptionLink: ticket.subscriptionLink || (ticket.subscription ? await safeHappLink(ticket.subscription.subToken) : ''),
    device: ticket.device,
    issueType: ticket.issueType,
    warrantyDevice: ticket.storeWarrantyDevice ? {
      id: ticket.storeWarrantyDevice.id, orderId: ticket.storeWarrantyDevice.orderLine.orderId,
      name: ticket.storeWarrantyDevice.orderLine.name, variantName: ticket.storeWarrantyDevice.orderLine.variantName,
      serial: ticket.storeWarrantyDevice.serial, imei: ticket.storeWarrantyDevice.imei,
      warrantyStartsAt: ticket.storeWarrantyDevice.warrantyStartsAt, warrantyEndsAt: ticket.storeWarrantyDevice.warrantyEndsAt,
      provider: ticket.storeWarrantyDevice.provider, conditions: ticket.storeWarrantyDevice.conditions,
    } : null,
    assignedToId: staffView ? ticket.assignedToId : undefined,
    slaDueAt: staffView ? ticket.slaDueAt : undefined,
    firstResponseAt: staffView ? ticket.firstResponseAt : undefined,
    messages: ticket.messages.filter(m => staffView || !m.internal).map((m) => ({
      id: m.id,
      ...(receipts ? { receipt: receipts.get(m.id) } : {}),
      fromAdmin: m.fromAdmin,
      internal: m.internal,
      body: renderMessage(m.body),
      createdAt: m.createdAt,
      attachments: m.attachments.map(file => ({ id: file.id, name: file.originalName, mimeType: file.mimeType, size: file.size, url: `/api/tickets/${ticket.id}/attachments/${file.id}` })),
    })),
  })
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export async function POST(req: NextRequest, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  if (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host)) return err('درخواست باید از همین سایت ارسال شود', 403)
  const params = await paramsPromise
  const user = await requireUser(req)
  if (!user) return err('unauthorized', 401)
  const id = Number(params.id)
  if (!Number.isSafeInteger(id) || id <= 0) return err('invalid ticket id', 400)
  const ticket = await db.ticket.findUnique({ where: { id }, select: { ...ticketWorkflowSelect, userId: true, storePrimaryTicketId: true } })
  if (!ticket) return err('not found', 404)
  const storeThread = ticket.orderId !== null && ticket.expertRequestKey === `store:${ticket.orderId}`
  if (storeThread && !await isModuleEnabled('store')) return err('not found', 404)
  if (storeThread && !(await rateLimitStrict(`store:ticket-reply:${user.id}`, 40, 60_000)).ok) return err('کمی بعد تلاش کنید', 429)
  let body: any, files: Awaited<ReturnType<typeof parseTicketSubmission>>['files']
  try { ({ body, files } = await parseTicketSubmission(req)) }
  catch (error) { return error instanceof TicketUploadError ? err(error.message, error.status) : err('Could not read reply / دریافت پاسخ ممکن نشد') }
  const staffReply = user.role === 'ADMIN' && body?.asCustomer !== true
  if (staffReply) {
    const agent = await requirePerm(req, 'tickets.handle')
    if (!agent || !await canHandleTicket(agent, ticket.department)) return err('forbidden', 403)
    if (body?.internal !== true && heldByAnother(agent, ticket.assignedToId)) return err(HELD_BY_ANOTHER, 403)
  } else if (ticket.userId !== user.id) return err('forbidden', 403)
  if (ticket.storePrimaryTicketId !== null) return err('این پیگیری متصل شده است؛ پیام جدید را در گفت‌وگوی اصلی سفارش ارسال کنید', 409, { code: 'TICKET_LINKED' })
  const message = sanitizeMessage(String(body?.message || '').trim())
  const plain = richTextToPlain(message)
  if (!plain) return err('Message is required / متن پیام الزامی است')
  if (!staffReply && ticket.expertRequestKey && ((!storeThread && files.length) || (storeThread ? containsExpertSecret(plain) : /^[\p{Nd}\s-]{4,16}$/u.test(plain)))) {
    return err('فقط نتیجهٔ اقدام یا توضیح سفارش را به‌صورت متنی بفرستید. کد ورود و پیوست پذیرفته نمی‌شود.', 422)
  }
  if (message.length > 12000) return err('Message is too long / متن پیام طولانی است')

  const internal = body?.internal === true
  const close = body?.close === true
  if (internal && !staffReply) return err('forbidden', 403)
  if (internal && close) return err('an internal note cannot close the ticket')
  try { await saveTicketFiles(files) }
  catch { return err('Could not save attachments / ذخیرهٔ پیوست‌ها ممکن نشد', 500) }
  let messageId: number | null
  try { messageId = await db.$transaction(async tx => {
    let assigneeId: number | null = null
    if (storeThread) {
      const source = await tx.order.findFirst({ where: { id: ticket.orderId!, userId: ticket.userId, status: 'PAID', productDelivery: { is: { status: { in: ['PENDING', 'PROCESSING', 'DELIVERED'] } } }, ...(staffReply ? { assigneeId: user.id } : {}) }, select: { assigneeId: true, updatedAt: true } })
      if (!source || !(await tx.order.updateMany({ where: { id: ticket.orderId!, userId: ticket.userId, status: 'PAID', assigneeId: source.assigneeId, updatedAt: source.updatedAt }, data: { updatedAt: new Date(Math.max(Date.now(), source.updatedAt.getTime() + 1)) } })).count) return null
      assigneeId = source.assigneeId
    }
    const sent = await persistTicketReply(tx, ticket, user.id, { message, staffReply, internal, close, files })
    if (sent && storeThread && !staffReply) await notifyOrderCustomerReply(tx, ticket.orderId!, assigneeId, sent)
    return sent
  }) } catch {
    await removeTicketFiles(files)
    return err('Could not send reply / ارسال پاسخ ممکن نشد', 500)
  }
  if (messageId === null) {
    await removeTicketFiles(files)
    return err(TICKET_CHANGED, 409, { code: 'TICKET_CHANGED' })
  }
  if (staffReply && !internal) {
    await notifyTicketReply(id, ticket.userId, messageId).catch(() => {})
  }
  return ok({ sent: true })
}
