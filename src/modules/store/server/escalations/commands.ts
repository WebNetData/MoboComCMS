import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { requirePerm, requireUser } from '@/modules/identity/server/access'
import { auditAdminStrict } from '@/platform/audit/server'
import { ESCALATION_KINDS, ESCALATION_REASONS } from '@/modules/store/domain/escalations'
import { StoreError } from '@/modules/store/domain/store'
import { lockOrderDispatch } from '@/modules/store/server/packing'
import { assignOrder } from '@/modules/store/server/order-work'
import { assertExpertAssignment } from '@/modules/store/server/expert-operations'
import { ensureOrderConversation, notifyOrderCustomerReply } from '@/modules/store/server/order-conversation'
import { persistTicketReply, notifyTicketReply } from '@/modules/support/server/ticket-reply'
import { paidEscalationOrder, escalationView, escalationWorkOpen } from './state'

const integer = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2147483647
const conflict = () => new StoreError('درخواست، کارشناس یا روند هم‌زمان تغییر کرد؛ اطلاعات را تازه کنید', 409, 'ESCALATION_CHANGED')
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
export async function requestOrderEscalation(req: NextRequest, userId: number, orderId: number, input: Record<string, unknown>, now = new Date()) {
  if (typeof input.kind !== 'string' || !Object.hasOwn(ESCALATION_KINDS, input.kind) || typeof input.reason !== 'string' || !Object.hasOwn(ESCALATION_REASONS, input.reason) || typeof input.requestKey !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(input.requestKey)) throw new StoreError('درخواست بررسی معتبر نیست')
  const hash = digest({ kind: input.kind, reason: input.reason })
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, orderId)
    const actor = await requireUser(req, tx)
    if (!actor || actor.id !== userId) throw new StoreError('حساب در دسترس نیست', 401)
    const access = { userId }, order = await paidEscalationOrder(tx, orderId, access)
    const replay = await tx.orderEscalation.findUnique({ where: { requestKey: input.requestKey as string } })
    if (replay) { if (replay.orderId !== orderId || replay.requestHash !== hash) throw conflict(); return escalationView(tx, order, access, now) }
    if (!escalationWorkOpen(order) || order.assigneeId === null) throw new StoreError('برای رسیدگیِ باز و دارای کارشناس می‌توانید درخواست بررسی ثبت کنید', 409)
    await tx.orderEscalation.updateMany({ where: { orderId, status: 'REQUESTED', expiresAt: { lte: now } }, data: { status: 'EXPIRED', version: { increment: 1 }, decidedAt: now } })
    if (await tx.orderEscalation.count({ where: { orderId } }) >= 5) throw new StoreError('سقف درخواست‌های بررسی این سفارش تکمیل شده است؛ از گفت‌وگو پیگیری کنید', 409)
    if (await tx.orderEscalation.count({ where: { orderId, status: 'REQUESTED' } })) throw new StoreError('درخواست قبلی هنوز منتظر بررسی مدیر است', 409)
    const row = await tx.orderEscalation.create({ data: { orderId, kind: input.kind as string, reason: input.reason as string, requestedAssigneeId: order.assigneeId, requestKey: input.requestKey as string, requestHash: hash, createdAt: now, expiresAt: new Date(now.getTime() + 72 * 3600000) } })
    const ticket = await ensureOrderConversation(tx, orderId, userId, order.assigneeId)
    const message = await persistTicketReply(tx, ticket, userId, { message: 'درخواست بررسی مدیر در صف فروشگاه ثبت شد؛ این درخواست به‌تنهایی کار را متوقف نمی‌کند و کارشناس را تغییر نمی‌دهد.', staffReply: false, internal: false })
    if (!message) throw conflict()
    await notifyOrderCustomerReply(tx, orderId, order.assigneeId, message)
    await auditAdminStrict({ req, actor, action: 'store.escalation.create', targetType: 'order', targetId: orderId, metadata: { requestId: row.id } }, tx)
    return escalationView(tx, order, access, now)
  })
}
export async function decideOrderEscalation(req: NextRequest, orderId: number, userId: number, manager: boolean, input: Record<string, unknown>) {
  const action = String(input.action)
  if (!integer(input.id) || !integer(input.version) || !['CANCEL','RESOLVE','REJECT','REASSIGN'].includes(action)) throw new StoreError('تصمیم یا نسخهٔ درخواست معتبر نیست')
  if (manager ? action === 'CANCEL' : action !== 'CANCEL') throw new StoreError('این تصمیم مجاز نیست', 403)
  if (action === 'RESOLVE' && !['KEEP_SPECIALIST','ALREADY_HANDLED'].includes(String(input.resolution)) || action === 'REJECT' && !['NO_CHANGE_NEEDED','CONTACT_IN_THREAD'].includes(String(input.resolution))) throw new StoreError('نتیجهٔ معتبر را انتخاب کنید')
  if (action === 'REASSIGN' && (!integer(input.targetExpertId) || input.expectedAssigneeId !== null && !integer(input.expectedAssigneeId) || input.expectedWorkVersion !== null && !integer(input.expectedWorkVersion))) throw new StoreError('کارشناس یا نسخهٔ روند معتبر نیست')
  const resolution = action === 'REASSIGN' ? 'EXPERT_CHANGED' : action === 'CANCEL' ? '' : String(input.resolution)
  const status = action === 'REASSIGN' ? 'REASSIGNED' : action === 'CANCEL' ? 'CANCELLED' : action === 'REJECT' ? 'REJECTED' : 'RESOLVED'
  const decisionHash = digest({ action, id: input.id, version: input.version, resolution, ...(action === 'REASSIGN' ? { targetExpertId: input.targetExpertId, expectedAssigneeId: input.expectedAssigneeId, expectedWorkVersion: input.expectedWorkVersion } : {}) })
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, orderId)
    const actor = manager ? await requirePerm(req, 'orders.manage', tx) : await requireUser(req, tx)
    if (!actor || actor.id !== userId) throw new StoreError('دسترسی مجاز نیست', 403)
    const access = manager ? { managerId: actor.id } : { userId: actor.id }, order = await paidEscalationOrder(tx, orderId, access)
    const row = await tx.orderEscalation.findFirst({ where: { id: input.id as number, orderId } })
    if (!row) throw new StoreError('درخواست پیدا نشد', 404)
    if (row.status === status && row.version === Number(input.version) + 1) { if (row.decidedById !== actor.id || row.decisionHash !== decisionHash) throw conflict(); return escalationView(tx, order, access) }
    if (row.status !== 'REQUESTED' || row.version !== input.version || row.expiresAt <= new Date()) throw conflict()
    if (action === 'RESOLVE' && resolution === 'KEEP_SPECIALIST' && (!escalationWorkOpen(order) || order.assigneeId === null)) throw new StoreError('رسیدگی فعالی با کارشناس فعلی وجود ندارد؛ نتیجهٔ پیگیری از مسیر موجود را انتخاب کنید', 409)
    if (action === 'REASSIGN') {
      if (!escalationWorkOpen(order) || order.assigneeId !== input.expectedAssigneeId || (order.expertWork?.version || null) !== input.expectedWorkVersion || order.assigneeId === input.targetExpertId) throw conflict()
      const eligible = await assertExpertAssignment(tx, { orderId, targetId: input.targetExpertId as number, actorId: actor.id, manager: true })
      if (!eligible.enforced || !('profile' in eligible) || !eligible.profile) throw new StoreError('برای تغییر کارشناس باید وضعیت، حضور و ظرفیت او تنظیم شده باشد', 409)
    }
    const changed = await tx.orderEscalation.updateMany({ where: { id: row.id, orderId, status: 'REQUESTED', version: row.version, expiresAt: { gt: new Date() } }, data: { status, version: { increment: 1 }, decidedAt: new Date(), decidedById: actor.id, resolution, decisionHash, ...(action === 'REASSIGN' ? { targetAssigneeId: input.targetExpertId as number } : {}) } })
    if (changed.count !== 1) throw conflict()
    if (action === 'REASSIGN') {
      await assignOrder(orderId, input.targetExpertId, { actorId: actor.id, manager: true }, { expert: { expectedAssigneeId: order.assigneeId }, beforeWrite: async () => {}, commit: async () => {} }, tx)
    }
    const current = await paidEscalationOrder(tx, orderId, access), ticket = await ensureOrderConversation(tx, orderId, current.userId, current.assigneeId)
    const text = action === 'CANCEL' ? 'مشتری درخواست بررسی مدیر را لغو کرد؛ روند رسیدگی و تحویل تغییری نکرد.' : action === 'REASSIGN' ? 'مدیر درخواست را بررسی کرد و سفارش را به کارشناس واجد شرایط دیگری سپرد. روند و وضعیت توقف قبلی حفظ شده و ادامهٔ هماهنگی در همین گفت‌وگو است.' : action === 'REJECT' ? 'مدیر درخواست بررسی را رسیدگی کرد؛ تغییر کارشناس تأیید نشد. برای هماهنگی بیشتر از همین گفت‌وگو پیگیری کنید.' : resolution === 'KEEP_SPECIALIST' ? 'مدیر درخواست را بررسی کرد؛ رسیدگی با کارشناس فعلی ادامه پیدا می‌کند.' : 'مدیر درخواست را بررسی کرد و نتیجهٔ پیگیری از مسیر موجود ثبت شد؛ ادامهٔ هماهنگی در همین گفت‌وگو است.'
    const message = await persistTicketReply(tx, ticket, actor.id, { message: text, staffReply: manager, internal: false, responseRequired: false })
    if (!message) throw conflict()
    if (manager) await notifyTicketReply(ticket.id, current.userId, message, tx)
    else await notifyOrderCustomerReply(tx, orderId, current.assigneeId, message)
    await auditAdminStrict({ req, actor, action: `store.escalation.${action.toLowerCase()}`, targetType: 'order', targetId: orderId, metadata: { requestId: row.id, ...(action === 'REASSIGN' ? { targetId: input.targetExpertId } : {}) } }, tx)
    return escalationView(tx, current, access)
  })
}
