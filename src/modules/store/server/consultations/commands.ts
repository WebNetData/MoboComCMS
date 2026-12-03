import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { auditAdminStrict } from '@/platform/audit/server'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { sanitizeMessage, richTextToPlain } from '@/shared/content/sanitize'
import { containsExpertSecret } from '@/modules/support/domain/expert-order-ticket'
import { persistTicketReply } from '@/modules/support/server/ticket-reply'
import { CONSULTATION_TOPICS } from '@/modules/store/domain/consultations'
import { StoreError } from '@/modules/store/domain/store'
import { escalationWorkOpen } from '@/modules/store/server/escalations'
import { lockOrderDispatch } from '@/modules/store/server/packing'
import { ensureOrderConversation } from '@/modules/store/server/order-conversation'
import { consultationActor, consultationOrder, consultationCandidates, consultationSelect, consultationGrant, orderConsultations, consultationInbox } from './read'

const integer = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2147483647
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const conflict = () => new StoreError('دعوت یا روند سفارش تغییر کرده است؛ اطلاعات را تازه کنید', 409, 'CONSULTATION_CHANGED')
function safeText(value: unknown) {
  if (typeof value !== 'string' || value.length > 2000 || !value.trim() || containsExpertSecret(value) || /[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value)) throw new StoreError('متن سادهٔ غیرمحرمانه تا ۲۰۰۰ نویسه وارد کنید؛ اطلاعات حساب و کد ورود را ننویسید')
  return value.trim()
}
export async function requestConsultation(req: NextRequest, orderId: number, input: Record<string, unknown>, now = new Date()) {
  if (!integer(input.consultantId) || typeof input.topic !== 'string' || !Object.hasOwn(CONSULTATION_TOPICS, input.topic) || typeof input.requestKey !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(input.requestKey)) throw new StoreError('مشاور، موضوع یا شناسهٔ دعوت معتبر نیست')
  const question = safeText(input.question), hash = digest({ consultantId: input.consultantId, topic: input.topic, question })
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, orderId)
    const { actor, manager } = await consultationActor(req, tx), order = await consultationOrder(tx, orderId)
    if (!manager && order.assigneeId !== actor.id) throw new StoreError('فقط کارشناس فعلی یا مدیر سفارش می‌تواند مشاور دعوت کند', 403)
    const replay = await tx.storeConsultation.findUnique({ where: { requestKey: input.requestKey as string } })
    if (replay) { if (replay.requestedById !== actor.id || replay.requestHash !== hash || !(await tx.ticket.count({ where: { id: replay.ticketId, orderId, userId: order.userId, expertRequestKey: `store:${orderId}` } }))) throw conflict(); return orderConsultations(tx, req, orderId) }
    if (!escalationWorkOpen(order) || order.assigneeId === null || input.consultantId === actor.id) throw new StoreError('مشاوره برای رسیدگی باز و با کارشناس دیگر است', 409)
    await tx.$queryRaw`SELECT "userId" FROM "StoreExpertProfile" WHERE "userId" = ${input.consultantId as number} FOR UPDATE`
    // Validate the full canonical candidate set; the bounded UI list is never authorization.
    if (!(await consultationCandidates(tx, order)).some(row => row.userId === input.consultantId)) throw new StoreError('مشاور در تخصص و حضور فعلی این سفارش در دسترس نیست', 409)
    if (await tx.storeConsultation.count({ where: { consultantId: input.consultantId as number, status: 'REQUESTED', expiresAt: { gt: now } } }) >= 3) throw new StoreError('ظرفیت دعوت‌های باز این مشاور تکمیل است', 409)
    if (await tx.storeConsultation.count({ where: { ticket: { is: { orderId } } } }) >= 8) throw new StoreError('سقف مشاوره‌های این سفارش تکمیل است', 409)
    const ticket = await ensureOrderConversation(tx, orderId, order.userId, order.assigneeId)
    const questionMessageId = await persistTicketReply(tx, ticket, actor.id, { message: sanitizeMessage(question), staffReply: true, internal: true })
    if (!questionMessageId) throw conflict()
    const row = await tx.storeConsultation.create({ data: { ticketId: ticket.id, questionMessageId, requestedById: actor.id, consultantId: input.consultantId as number, holderId: order.assigneeId, assignmentEventId: order.assignmentEventId, topic: input.topic as string, requestKey: input.requestKey as string, requestHash: hash, createdAt: now, expiresAt: new Date(now.getTime() + 30 * 60000) } })
    await createInboxEvent({ userId: input.consultantId as number, kind: 'STORE_EXPERT_CONSULTATION', dedupeKey: `store-consultation:${row.id}:request`, titleEn: 'Specialist consultation', titleFa: 'دعوت به مشاورهٔ داخلی', bodyFa: 'یک پرسش غیرمحرمانه برای بررسی شما ثبت شده است.', href: '/admin/store/consultations' }, tx)
    await auditAdminStrict({ req, actor, action: 'store.consultation.create', targetType: 'order', targetId: orderId, metadata: { consultationId: row.id, consultantId: row.consultantId } }, tx)
    return orderConsultations(tx, req, orderId)
  })
}
export async function decideConsultation(req: NextRequest, orderId: number | null, input: Record<string, unknown>) {
  const action = String(input.action)
  if (!integer(input.id) || !integer(input.version) || !['ANSWER','DECLINE','CANCEL'].includes(action) || (orderId !== null) !== (action === 'CANCEL')) throw new StoreError('تصمیم یا نسخهٔ مشاوره معتبر نیست')
  const answer = action === 'ANSWER' ? safeText(input.answer) : '', status = action === 'ANSWER' ? 'ANSWERED' : action === 'DECLINE' ? 'DECLINED' : 'CANCELLED'
  const hash = digest({ action, id: input.id, version: input.version, answer })
  await db.$transaction(async tx => {
    const { actor, manager } = await consultationActor(req, tx)
    const lookup = await tx.storeConsultation.findFirst({ where: { id: input.id as number, ...(orderId === null ? { consultantId: actor.id } : { ticket: { is: { orderId } } }) }, select: { ticket: { select: { orderId: true } } } })
    if (!lookup?.ticket.orderId) throw new StoreError('مشاوره پیدا نشد', 404)
    const id = lookup.ticket.orderId
    await lockOrderDispatch(tx, id)
    const order = await consultationOrder(tx, id), row = await tx.storeConsultation.findUnique({ where: { id: input.id as number }, select: consultationSelect })
    if (!row || action === 'CANCEL' && !manager && order.assigneeId !== actor.id || action !== 'CANCEL' && row.consultantId !== actor.id) throw new StoreError('مشاوره در دسترس نیست', 404)
    if (action !== 'CANCEL' && !consultationGrant(row, order)) throw new StoreError('دسترسی این دعوت پایان یافته است', 404)
    if (row.status === status && row.version === Number(input.version) + 1) { if (row.decidedById !== actor.id || row.decisionHash !== hash) throw conflict(); return }
    if (row.status !== 'REQUESTED' || row.version !== input.version || !consultationGrant(row, order) || !richTextToPlain(row.questionMessage.body)) throw conflict()
    const ticket = await ensureOrderConversation(tx, id, order.userId, order.assigneeId)
    let replyMessageId: number | null = null
    if (action === 'ANSWER') { replyMessageId = await persistTicketReply(tx, ticket, actor.id, { message: sanitizeMessage(answer), staffReply: true, internal: true }); if (!replyMessageId) throw conflict() }
    const changed = await tx.storeConsultation.updateMany({ where: { id: row.id, version: row.version, status: 'REQUESTED', consultantId: row.consultantId, expiresAt: { gt: new Date() } }, data: { status, version: { increment: 1 }, replyMessageId, decidedAt: new Date(), decidedById: actor.id, decisionHash: hash } })
    if (changed.count !== 1) throw conflict()
    if (action !== 'CANCEL' && order.assigneeId !== null) await createInboxEvent({ userId: order.assigneeId, kind: 'STORE_EXPERT_CONSULTATION', dedupeKey: `store-consultation:${row.id}:decision`, titleEn: 'Consultation updated', titleFa: action === 'ANSWER' ? 'پاسخ مشاوره ثبت شد' : 'دعوت مشاوره پذیرفته نشد', bodyFa: 'مشاورهٔ داخلی سفارش را بررسی کنید.', href: `/admin/store/orders/${id}` }, tx)
    await auditAdminStrict({ req, actor, action: `store.consultation.${action.toLowerCase()}`, targetType: 'order', targetId: id, metadata: { consultationId: row.id } }, tx)
  })
  // Project after committing the single-order command. Inbox takes sorted locks
  // across several orders; never acquire those while holding a later order here.
  return db.$transaction(tx => orderId === null ? consultationInbox(tx, req) : orderConsultations(tx, req, orderId))
}
