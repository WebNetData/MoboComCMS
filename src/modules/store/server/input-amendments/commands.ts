import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { requirePerm } from '@/modules/identity/server/access'
import { auditAdminStrict } from '@/platform/audit/server'
import { digitalFingerprint } from '@/modules/catalog/server/digital-delivery'
import { StoreError } from '@/modules/store/domain/store'
import { amendedAnswers, amendmentChanges, INPUT_AMENDMENT_REASONS, MAX_INPUT_AMENDMENTS } from '@/modules/store/domain/input-amendments'
import { returnedLineQuantity } from '@/modules/store/domain/line-delivery'
import { openAnswers, sealAnswers } from '@/modules/store/server/order-inputs'
import { lockOrderDispatch } from '@/modules/store/server/packing'
import { ensureOrderConversation } from '@/modules/store/server/order-conversation'
import { persistTicketReply } from '@/modules/support/server/ticket-reply'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { amendmentWindow, expireInputAmendments, paidAmendmentOrder } from './state'

const integer = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2147483647
const conflict = () => new StoreError('مشخصات یا درخواست هم‌زمان تغییر کرد؛ صفحه را تازه کنید', 409, 'INPUT_AMENDMENT_CHANGED')

export async function requestInputAmendment(userId: number, orderId: number, input: Record<string, unknown>) {
  if (!integer(input.lineId) || !integer(input.inputVersion) || typeof input.requestKey !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(input.requestKey) || typeof input.reason !== 'string' || !Object.hasOwn(INPUT_AMENDMENT_REASONS, input.reason)) throw new StoreError('شناسه، نسخه یا دلیل اصلاح معتبر نیست')
  const lineId = input.lineId as number, baseInputVersion = input.inputVersion as number, requestKey = input.requestKey, reason = input.reason
  let changes: Record<string, string>
  try { changes = amendmentChanges(input.changes) } catch (error) { throw new StoreError(error instanceof Error ? error.message : 'مشخصات معتبر نیست') }
  const hash = digitalFingerprint(JSON.stringify({ lineId, baseInputVersion, reason, changes }))
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, orderId)
    const order = await paidAmendmentOrder(tx, orderId, userId)
    const replay = await tx.orderInputAmendment.findUnique({ where: { requestKey } })
    if (replay) { if (replay.orderId !== orderId || replay.lineId !== lineId || replay.requestHash !== hash || replay.erasedAt) throw conflict(); return { id: replay.id, status: replay.status } }
    await expireInputAmendments(new Date(), tx, orderId)
    const line = order.lines.find(item => item.id === lineId)
    if (!amendmentWindow(order) || !line || line.kind !== 'VIRTUAL' || line.deliveryMode !== 'MANUAL' || line.sellerId !== null || line.delivery || line.sellerStatus === 'CANCELLED' || returnedLineQuantity(line.line, line.quantity, order.returns) !== 0 || !line.inputs || line.inputsErasedAt) throw new StoreError('اصلاح مشخصات فقط پیش از شروع این خدمت در دسترس است', 409, 'INPUT_AMENDMENT_CLOSED')
    if (line.inputVersion !== baseInputVersion) throw conflict()
    if (await tx.orderInputAmendment.count({ where: { orderId } }) >= MAX_INPUT_AMENDMENTS) throw new StoreError('سقف درخواست‌های اصلاح این سفارش تکمیل شده است', 409)
    if (await tx.orderInputAmendment.count({ where: { lineId, status: 'REQUESTED' } })) throw new StoreError('درخواست قبلی هنوز منتظر بررسی است', 409)
    let proposed: string
    try { proposed = sealAnswers(amendedAnswers(openAnswers(line.inputs), changes)) } catch (error) { throw new StoreError(error instanceof Error ? error.message : 'مشخصات معتبر نیست') }
    const now = new Date()
    // Also write the shared Order claim: a Serializable start transaction may
    // have taken its snapshot before waiting on our row lock. Its stale claim
    // must conflict instead of missing the newly committed pending proposal.
    const held = await tx.order.updateMany({ where: { id: orderId, status: 'PAID', updatedAt: order.updatedAt }, data: { updatedAt: new Date(Math.max(now.getTime(), order.updatedAt.getTime() + 1)) } })
    if (held.count !== 1) throw conflict()
    const row = await tx.orderInputAmendment.create({ data: { orderId, lineId, baseInputVersion, reason, requestKey, requestHash: hash, originalInputs: line.inputs, proposedInputs: proposed, createdAt: now, expiresAt: new Date(now.getTime() + 7 * 86400000) } })
    const ticket = await ensureOrderConversation(tx, orderId, userId, order.assigneeId)
    if (!await persistTicketReply(tx, ticket, userId, { message: 'درخواست اصلاح مشخصات پیش از شروع خدمت ثبت شد؛ جزئیات فقط در بخش امن اصلاح مشخصات همین سفارش قابل بررسی است.', staffReply: false, internal: false })) throw conflict()
    await tx.orderEvent.create({ data: { orderId, status: 'NOTE', note: 'درخواست اصلاح مشخصات پیش از شروع خدمت ثبت شد', actorId: userId } })
    return { id: row.id, status: row.status }
  }, { timeout: 15000 })
}

export async function decideInputAmendment(req: NextRequest, access: { userId: number } | { actor: { id: number; email: string } }, orderId: number, input: Record<string, unknown>) {
  if (!integer(input.id) || !integer(input.version) || !['ACCEPT', 'REJECT', 'CANCEL'].includes(String(input.action))) throw new StoreError('تصمیم یا نسخهٔ درخواست معتبر نیست')
  const id = input.id as number, version = input.version as number, action = String(input.action)
  if ('userId' in access ? action !== 'CANCEL' : action === 'CANCEL') throw new StoreError('این تصمیم برای شما مجاز نیست', 403)
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, orderId)
    const order = await paidAmendmentOrder(tx, orderId, 'userId' in access ? access.userId : undefined)
    let actorId: number
    if ('actor' in access) {
      const manager = await requirePerm(req, 'orders.manage', tx), worker = manager || await requirePerm(req, 'store.orders.handle', tx)
      if (!worker || worker.id !== access.actor.id || !manager && order.assigneeId !== access.actor.id) throw new StoreError('فقط کارشناس فعلی یا مدیر می‌تواند تصمیم بگیرد', 403)
      actorId = access.actor.id
    } else actorId = access.userId
    const row = await tx.orderInputAmendment.findFirst({ where: { id, orderId } })
    const status = action === 'ACCEPT' ? 'ACCEPTED' : action === 'REJECT' ? 'REJECTED' : 'CANCELLED'
    if (!row) throw new StoreError('درخواست پیدا نشد', 404)
    if (row.status === status && row.version === version + 1 && row.decidedBy === actorId) return { id, status }
    if (row.version !== version || row.status !== 'REQUESTED' || row.expiresAt <= new Date() || row.erasedAt) throw conflict()
    if (action === 'ACCEPT') {
      const line = order.lines.find(item => item.id === row.lineId)
      if (!amendmentWindow(order) || !line || line.delivery || line.sellerStatus === 'CANCELLED' || returnedLineQuantity(line.line, line.quantity, order.returns) !== 0 || !row.proposedInputs || !row.originalInputs) throw new StoreError('کار شروع شده یا مشخصات دیگر قابل اصلاح نیست', 409, 'INPUT_AMENDMENT_CLOSED')
      // An eraser may run without the Order lock; compare ciphertext+erasure and
      // version together so acceptance cannot resurrect deleted private inputs.
      const changed = await tx.orderLine.updateMany({ where: { id: row.lineId, orderId, inputVersion: row.baseInputVersion, inputs: row.originalInputs, inputsErasedAt: null }, data: { inputs: row.proposedInputs, inputVersion: { increment: 1 } } })
      if (changed.count !== 1) throw conflict()
    }
    const now = new Date(), changed = await tx.orderInputAmendment.updateMany({ where: { id, orderId, version, status: 'REQUESTED', erasedAt: null, expiresAt: { gt: now } }, data: { status, version: { increment: 1 }, decidedAt: now, decidedBy: actorId, ...(status === 'ACCEPTED' ? {} : { originalInputs: '', proposedInputs: '', requestHash: '', erasedAt: now }) } })
    if (changed.count !== 1) throw conflict()
    const message = status === 'ACCEPTED' ? 'اصلاح مشخصات پذیرفته شد و اطلاعات مؤثر انجام خدمت به‌روز شد؛ مبلغ و شرایط خرید اولیه محفوظ است.' : status === 'REJECTED' ? 'درخواست اصلاح مشخصات رد شد؛ انجام خدمت بر اساس اطلاعات قبلی است.' : 'درخواست اصلاح مشخصات توسط مشتری لغو شد.'
    const ticket = await ensureOrderConversation(tx, orderId, order.userId!, order.assigneeId)
    if (!await persistTicketReply(tx, ticket, actorId, { message, staffReply: 'actor' in access, internal: false, responseRequired: false })) throw conflict()
    await tx.orderEvent.create({ data: { orderId, status: 'NOTE', note: message, actorId } })
    if ('actor' in access) {
      await auditAdminStrict({ req, actor: access.actor, action: 'store.inputs.amendment.decide', targetType: 'order', targetId: orderId, metadata: { amendmentId: id, lineId: row.lineId, status } }, tx)
      await createInboxEvent({ userId: order.userId!, kind: 'ORDER_STATUS', dedupeKey: `store-input-amendment:${id}:${status}`, titleFa: status === 'ACCEPTED' ? 'اصلاح مشخصات سفارش پذیرفته شد' : 'نتیجهٔ بررسی اصلاح مشخصات', titleEn: 'Order input amendment reviewed', bodyFa: 'نتیجه را در بخش اصلاح مشخصات سفارش ببینید.', href: `/dashboard/orders/${orderId}` }, tx)
    }
    return { id, status }
  }, { timeout: 15000 })
}
