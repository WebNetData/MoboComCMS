import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { requirePerm, requireUser } from '@/modules/identity/server/access'
import { auditAdminStrict } from '@/platform/audit/server'
import { PAUSE_REQUEST_REASONS, PAUSE_DECLINE_REASONS } from '@/modules/store/domain/pause-requests'
import { StoreError } from '@/modules/store/domain/store'
import { lockOrderDispatch } from '@/modules/store/server/packing'
import { ensureOrderConversation, notifyOrderCustomerReply } from '@/modules/store/server/order-conversation'
import { persistTicketReply, notifyTicketReply } from '@/modules/support/server/ticket-reply'
import { holdExpertWork } from '@/modules/store/server/expert-operations'
import { paidPauseOrder, pauseWindow, pauseRequestsView } from './state'

const integer = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2147483647
const conflict = () => new StoreError('درخواست یا روند رسیدگی هم‌زمان تغییر کرد؛ اطلاعات را تازه کنید', 409, 'PAUSE_REQUEST_CHANGED')
export async function requestOrderPause(req: NextRequest, userId: number, orderId: number, input: Record<string, unknown>, now = new Date()) {
  if (!integer(input.workVersion) || typeof input.reason !== 'string' || !Object.hasOwn(PAUSE_REQUEST_REASONS, input.reason) || typeof input.requestKey !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(input.requestKey)) throw new StoreError('درخواست توقف معتبر نیست')
  const until = new Date(String(input.until || ''))
  if (!Number.isFinite(until.getTime())) throw new StoreError('زمان پیشنهادی معتبر نیست')
  const requestHash = createHash('sha256').update(JSON.stringify({ workVersion: input.workVersion, reason: input.reason, until: until.toISOString() })).digest('hex')
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, orderId)
    const actor = await requireUser(req, tx)
    if (!actor || actor.id !== userId) throw new StoreError('حساب در دسترس نیست', 401)
    const access = { userId }, order = await paidPauseOrder(tx, orderId, access)
    const replay = await tx.orderPauseRequest.findUnique({ where: { requestKey: input.requestKey as string } })
    if (replay) { if (replay.orderId !== orderId || replay.requestHash !== requestHash) throw conflict(); return pauseRequestsView(tx, order, access, now) }
    if (until.getTime() < now.getTime() + 5 * 60000 || until.getTime() > now.getTime() + 7 * 86400000) throw new StoreError('زمان پیشنهادی باید از پنج دقیقه تا هفت روز آینده باشد')
    if (!pauseWindow(order)) throw new StoreError('درخواست توقف برای رسیدگیِ در حال انجام در دسترس است', 409)
    if (order.expertWork?.version !== input.workVersion) throw conflict()
    await tx.orderPauseRequest.updateMany({ where: { orderId, status: 'REQUESTED', expiresAt: { lte: now } }, data: { status: 'EXPIRED', version: { increment: 1 }, decidedAt: now } })
    if (await tx.orderPauseRequest.count({ where: { orderId } }) >= 10) throw new StoreError('سقف درخواست‌های توقف این سفارش تکمیل شده است؛ از گفت‌وگو پیگیری کنید', 409)
    if (await tx.orderPauseRequest.count({ where: { orderId, status: 'REQUESTED' } })) throw new StoreError('درخواست قبلی هنوز منتظر بررسی است', 409)
    const row = await tx.orderPauseRequest.create({ data: { orderId, baseWorkVersion: input.workVersion as number, reason: input.reason as string, untilAt: until, requestKey: input.requestKey as string, requestHash, createdAt: now, expiresAt: new Date(Math.min(until.getTime(), now.getTime() + 86400000)) } })
    const ticket = await ensureOrderConversation(tx, orderId, userId, order.assigneeId)
    const message = await persistTicketReply(tx, ticket, userId, { message: 'درخواست توقف موقت رسیدگی ثبت شد؛ تا پذیرش کارشناس، کار به‌صورت خودکار متوقف نمی‌شود. نتیجه در بخش درخواست توقف همین سفارش مشخص می‌شود.', staffReply: false, internal: false })
    if (!message) throw conflict()
    await notifyOrderCustomerReply(tx, orderId, order.assigneeId, message)
    await auditAdminStrict({ req, actor, action: 'store.pause_request.create', targetType: 'order', targetId: orderId, metadata: { requestId: row.id, reason: row.reason } }, tx)
    return pauseRequestsView(tx, order, access, now)
  })
}

export async function decideOrderPause(req: NextRequest, orderId: number, userId: number, staff: boolean, input: Record<string, unknown>) {
  if (!integer(input.id) || !integer(input.version) || !['ACCEPT','REJECT','CANCEL'].includes(String(input.action))) throw new StoreError('تصمیم یا نسخهٔ درخواست معتبر نیست')
  const action = String(input.action)
  if (staff ? action === 'CANCEL' : action !== 'CANCEL') throw new StoreError('این تصمیم مجاز نیست', 403)
  if (action === 'ACCEPT' && !integer(input.workVersion)) throw new StoreError('نسخهٔ روند معتبر نیست')
  if (action === 'REJECT' && (typeof input.reason !== 'string' || !Object.hasOwn(PAUSE_DECLINE_REASONS, input.reason))) throw new StoreError('دلیل تصمیم را انتخاب کنید')
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, orderId)
    const actor = staff ? await requirePerm(req, 'orders.manage', tx) || await requirePerm(req, 'store.orders.handle', tx) : await requireUser(req, tx)
    if (!actor || actor.id !== userId) throw new StoreError('دسترسی مجاز نیست', 403)
    const access = staff ? { actorId: actor.id, manager: actor.roleId == null || !!actor.permissions?.includes('orders.manage') } : { userId: actor.id }, order = await paidPauseOrder(tx, orderId, access)
    if (staff && order.assigneeId !== actor.id) throw new StoreError('این تصمیم با کارشناس فعلی سفارش است', 403)
    const row = await tx.orderPauseRequest.findFirst({ where: { id: input.id as number, orderId } })
    if (!row) throw new StoreError('درخواست پیدا نشد', 404)
    const status = action === 'ACCEPT' ? 'ACCEPTED' : action === 'REJECT' ? 'REJECTED' : 'CANCELLED'
    if (row.status === status && row.version === Number(input.version) + 1) {
      if (row.decidedById !== actor.id || action === 'REJECT' && row.decisionReason !== input.reason || action === 'ACCEPT' && row.appliedWorkVersion !== Number(input.workVersion) + 1) throw conflict()
      return pauseRequestsView(tx, order, access)
    }
    if (row.status !== 'REQUESTED' || row.version !== input.version || row.expiresAt <= new Date()) throw conflict()
    const changed = await tx.orderPauseRequest.updateMany({ where: { id: row.id, orderId, version: row.version, status: 'REQUESTED', expiresAt: { gt: new Date() } }, data: { status, version: { increment: 1 }, decidedAt: new Date(), decidedById: actor.id, decisionReason: action === 'REJECT' ? String(input.reason) : '', ...(action === 'ACCEPT' ? { appliedWorkVersion: Number(input.workVersion) + 1 } : {}) } })
    if (!changed.count) throw conflict()
    if (action === 'ACCEPT') {
      if (!pauseWindow(order) || order.expertWork?.version !== input.workVersion) throw conflict()
      await holdExpertWork({ req, email: actor.email, orderId, actorId: actor.id, scope: { actorId: actor.id, manager: false }, version: input.workVersion, reason: 'توقف موقت با درخواست مشتری و پذیرش کارشناس', holdUntil: row.untilAt.toISOString() }, tx)
    }
    const ticket = await ensureOrderConversation(tx, orderId, order.userId!, order.assigneeId)
    const text = action === 'ACCEPT' ? 'درخواست توقف موقت پذیرفته شد؛ زمان پیگیری و وضعیت فعلی رسیدگی در همین سفارش نمایش داده می‌شود.' : action === 'REJECT' ? `درخواست توقف موقت پذیرفته نشد: ${PAUSE_DECLINE_REASONS[input.reason as keyof typeof PAUSE_DECLINE_REASONS]}` : 'مشتری درخواست توقف موقت را پس گرفت؛ این اقدام وضعیت انجام یا تحویل سفارش را تغییر نمی‌دهد.'
    const message = await persistTicketReply(tx, ticket, actor.id, { message: text, staffReply: staff, internal: false, responseRequired: false })
    if (!message) throw conflict()
    if (action === 'REJECT') await notifyTicketReply(ticket.id, order.userId!, message, tx)
    else if (action === 'CANCEL') await notifyOrderCustomerReply(tx, orderId, order.assigneeId, message)
    await auditAdminStrict({ req, actor, action: `store.pause_request.${action.toLowerCase()}`, targetType: 'order', targetId: orderId, metadata: { requestId: row.id } }, tx)
    return pauseRequestsView(tx, await paidPauseOrder(tx, orderId, access), access)
  })
}
