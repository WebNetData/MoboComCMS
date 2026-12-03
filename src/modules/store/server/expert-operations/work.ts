import type { Prisma } from '@prisma/client'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { isModuleEnabled } from '@/extensions/server/modules'
import { StoreError } from '@/modules/store/domain/store'
import { normalizeExpertOperationsPolicy, type ExpertStep } from '@/modules/store/domain/expert-operations'
import { parsePermissions } from '@/modules/identity/rbac'
import { db } from '@/platform/database/prisma'
import { readJsonSetting } from '@/modules/settings/server'
import { assignOrder, lockOrderWork, type OrderWorkScope } from '@/modules/store/server/order-work'
import { EXPERT_ASSIGNMENT_SCOPE, expertProductId, isMixedOrder } from '@/modules/store/server/order-conversation/scope'
import { assertExpertAssignment, autoAssignExpertOrder, staffHasOrderAccess } from './routing'
import type { NextRequest } from 'next/server'
import { auditAdminStrict } from '@/platform/audit/server'
import { safeText } from '@/modules/store/server/order-services/shared'

type CommandAudit = { req?: NextRequest; email?: string }
async function recordWork(tx: Prisma.TransactionClient, input: CommandAudit & { orderId: number; actorId: number }, action: string, summary = '') {
  const label: Record<string, string> = { initialize: 'روند رسیدگی آغاز شد', advance: 'مرحله تکمیل شد', hold: 'زمان پیگیری ثبت شد', resume: 'رسیدگی از سر گرفته شد' }
  await tx.orderEvent.create({ data: { orderId: input.orderId, actorId: input.actorId, status: 'EXPERT_WORK', visible: false, note: summary || label[action] || 'روند رسیدگی تغییر کرد' } })
  if (input.req) await auditAdminStrict({ req: input.req, actor: { id: input.actorId, email: input.email || '' }, action: `store.expert_work.${action}`, targetType: 'order', targetId: input.orderId }, tx)
}

type Work = { orderId: number; version: number; template: string; stepIndex: number; status: string; holdReason: string; holdUntil: Date | null; heldAt: Date | null; followupNotifiedAt: Date | null; updatedAt: Date; warrantyDays: number; warrantyTerms: string }
const MAX_HOLD_REASON = 400
const ACTIVE_DELIVERY = ['PENDING', 'PROCESSING']
const MAX_HOLD_MS = 30 * 24 * 60 * 60_000

const stepsOf = (raw: string): ExpertStep[] => {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((step): step is ExpertStep => !!step && typeof step === 'object' && typeof step.key === 'string' && typeof step.label === 'string' && typeof step.skill === 'string')
  } catch { return [] }
}

function parseWorkId(value: unknown) {
  const id = Number(value)
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2_147_483_647) throw new StoreError('شناسهٔ سفارش معتبر نیست')
  return id
}

async function activeOrder(tx: Prisma.TransactionClient, orderId: number) {
  const order = await tx.order.findFirst({
    where: { id: orderId, status: 'PAID', productId: { not: null }, ...EXPERT_ASSIGNMENT_SCOPE },
    select: { id: true, productId: true, userId: true, assigneeId: true, lines: { select: { kind: true, productId: true, deliveryMode: true, product: { select: { digitalMode: true, codesWhenEmpty: true } } } }, productDelivery: { select: { status: true } } },
  })
  if (!order || order.productId === null) throw new StoreError('سفارش مجازیِ در حال انجام پیدا نشد', 404, 'ORDER_NOT_FOUND')
  return { ...order, productId: expertProductId(order) }
}

function assertHolder(order: { assigneeId: number | null }, actorId: number, scope: OrderWorkScope) {
  if (order.assigneeId === null) throw new StoreError('ابتدا سفارش باید به کارشناس سپرده شود', 409, 'ORDER_UNASSIGNED')
  if (order.assigneeId !== actorId) throw new StoreError('این عملیات فقط در دست کارشناس فعلی سفارش است', 403, 'NOT_YOUR_WORK')
}

async function workForUpdate(tx: Prisma.TransactionClient, orderId: number, actorId: number, scope: OrderWorkScope) {
  await lockOrderWork(tx, orderId, scope)
  const order = await activeOrder(tx, orderId)
  assertHolder(order, actorId, scope)
  const work = await tx.storeExpertWork.findUnique({ where: { orderId } }) as Work | null
  if (!work) throw new StoreError('روند اجرای سفارش هنوز شروع نشده است', 409, 'EXPERT_WORK_MISSING')
  return { order, work }
}

function claimWork(tx: Prisma.TransactionClient, work: Work, expectedStatus: string, data: Partial<Work>) {
  return tx.storeExpertWork.updateMany({
    where: { orderId: work.orderId, version: work.version, status: expectedStatus },
    data: { ...data, version: { increment: 1 } },
  }).then(result => {
    if (result.count !== 1) throw new StoreError('روند سفارش هم‌زمان تغییر کرد؛ صفحه را تازه کنید', 409, 'CONFLICT')
    return work.version + 1
  })
}

export async function initializeExpertWork(input: CommandAudit & { orderId: number; actorId: number; scope: OrderWorkScope }) {
  const orderId = parseWorkId(input.orderId)
  return db.$transaction(async tx => {
    await lockOrderWork(tx, orderId, input.scope)
    const order = await activeOrder(tx, orderId)
    assertHolder(order, input.actorId, input.scope)
    await (await import('@/modules/store/server/input-amendments')).assertInputAmendmentsResolved(tx, orderId)
    const existing = await tx.storeExpertWork.findUnique({ where: { orderId } })
    if (existing) return { work: existing }
    const policy = normalizeExpertOperationsPolicy(await readJsonSetting('store.expert-operations.v1', tx))
    const template = policy.templates.find(row => row.productId === order.productId)
    if (isMixedOrder(order.lines) && !template) return { work: null }
    const procedure = template || { steps: [{ key: 'service', label: 'انجام خدمت', skill: '' }], warrantyDays: 0, warrantyTerms: '' }
    await assertExpertAssignment(tx, { orderId, targetId: order.assigneeId!, actorId: input.actorId, manager: input.scope.manager, requiredSkill: procedure.steps[0]?.skill })
    await tx.order.updateMany({ where: { id: orderId, storeWorkStartedAt: null }, data: { storeWorkStartedAt: new Date() } })
    const work = await tx.storeExpertWork.create({ data: {
      orderId, version: 1, template: JSON.stringify(procedure.steps), stepIndex: 0,
      status: procedure.steps.length ? 'ACTIVE' : 'READY_TO_DELIVER', holdReason: '', holdUntil: null, heldAt: null, followupNotifiedAt: null,
      warrantyDays: procedure.warrantyDays, warrantyTerms: procedure.warrantyTerms,
    } })
    await recordWork(tx, input, 'initialize')
    return { work }
  }, { isolationLevel: 'Serializable' }).catch(error => {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') throw new StoreError('روند سفارش هم‌زمان شروع شد؛ صفحه را تازه کنید', 409, 'CONFLICT')
    throw error
  })
}

export async function advanceExpertWork(input: CommandAudit & { orderId: number; actorId: number; scope: OrderWorkScope; version: unknown; targetExpertId?: unknown; summary?: unknown }) {
  const orderId = parseWorkId(input.orderId)
  const version = Number(input.version)
  if (!Number.isSafeInteger(version) || version < 1) throw new StoreError('نسخهٔ روند معتبر نیست')
  return db.$transaction(async tx => {
    const { order, work } = await workForUpdate(tx, orderId, input.actorId, input.scope)
    if (work.version !== version) throw new StoreError('روند سفارش هم‌زمان تغییر کرد؛ صفحه را تازه کنید', 409, 'CONFLICT')
    if (work.status !== 'ACTIVE') throw new StoreError('روند سفارش در وضعیت فعال نیست', 409, 'WORK_NOT_ACTIVE')
    const steps = stepsOf(work.template)
    if (!steps.length || work.stepIndex >= steps.length) throw new StoreError('مرحلهٔ فعالی برای تکمیل وجود ندارد', 409, 'WORK_STAGE_MISSING')
    const nextIndex = work.stepIndex + 1
    const summary = input.summary === undefined || input.summary === '' ? '' : safeText(input.summary, 1500)
    await recordWork(tx, input, 'advance', summary)
    const next = steps[nextIndex]
    if (!next) {
      const newVersion = await claimWork(tx, work, 'ACTIVE', { status: 'READY_TO_DELIVER', stepIndex: nextIndex, holdReason: '', holdUntil: null, heldAt: null })
      return { work: { ...work, version: newVersion, status: 'READY_TO_DELIVER', stepIndex: nextIndex } }
    }
    const targetRaw = input.targetExpertId === undefined ? order.assigneeId : Number(input.targetExpertId)
    if (!Number.isSafeInteger(targetRaw) || (targetRaw as number) <= 0) throw new StoreError('کارشناس مرحلهٔ بعد معتبر نیست')
    const targetId = targetRaw as number
    if (targetId !== order.assigneeId && !input.scope.manager) {
      // Only a current specialist may initiate handoff; canonical assignment still validates target authority.
      const candidate = await tx.user.findUnique({ where: { id: targetId }, select: { id: true } })
      if (!candidate) throw new StoreError('کارشناس مرحلهٔ بعد پیدا نشد', 404)
    }
    const moved = targetId !== order.assigneeId
    const transferHooks = {
      expert: { expectedAssigneeId: order.assigneeId },
      assignmentSkill: next.skill,
      ...(moved ? { handoff: true } : {}),
      beforeWrite: async (_inner: Prisma.TransactionClient) => {},
      commit: async (inner: Prisma.TransactionClient) => {
        const claimed = await inner.storeExpertWork.updateMany({ where: { orderId, version, status: 'ACTIVE' }, data: { stepIndex: nextIndex, version: { increment: 1 }, status: 'ACTIVE', holdReason: '', holdUntil: null, heldAt: null, followupNotifiedAt: null } })
        if (claimed.count !== 1) throw new StoreError('روند سفارش هم‌زمان تغییر کرد؛ صفحه را تازه کنید', 409, 'CONFLICT')
      },
    }
    if (!moved) {
      await assertExpertAssignment(tx, { orderId, targetId, actorId: input.actorId, manager: input.scope.manager, requiredSkill: next.skill })
      const newVersion = await claimWork(tx, work, 'ACTIVE', { stepIndex: nextIndex, holdReason: '', holdUntil: null, heldAt: null, followupNotifiedAt: null })
      return { work: { ...work, version: newVersion, stepIndex: nextIndex }, assigneeId: targetId }
    }
    await assignOrder(orderId, targetId, input.scope, transferHooks, tx)
    return { work: { ...work, version: version + 1, stepIndex: nextIndex }, assigneeId: targetId }
  }, { isolationLevel: 'Serializable' })
}

export async function holdExpertWork(input: CommandAudit & { orderId: number; actorId: number; scope: OrderWorkScope; version: unknown; reason: unknown; holdUntil: unknown }, transaction?: Prisma.TransactionClient) {
  const orderId = parseWorkId(input.orderId), version = Number(input.version)
  const reason = safeText(input.reason, MAX_HOLD_REASON)
  const holdUntil = new Date(String(input.holdUntil ?? ''))
  const now = new Date()
  if (!Number.isSafeInteger(version) || version < 1 || !reason || !Number.isFinite(holdUntil.getTime()) || holdUntil <= now || holdUntil.getTime() > now.getTime() + MAX_HOLD_MS) throw new StoreError('علت توقف و زمان پیگیری معتبر را وارد کنید')
  const write = async (tx: Prisma.TransactionClient) => {
    const { order, work } = await workForUpdate(tx, orderId, input.actorId, input.scope)
    if (work.version !== version || work.status !== 'ACTIVE') throw new StoreError('روند سفارش هم‌زمان تغییر کرده یا فعال نیست', 409, 'CONFLICT')
    const newVersion = await claimWork(tx, work, 'ACTIVE', { status: 'HELD', holdReason: reason, holdUntil, heldAt: now, followupNotifiedAt: null })
    await recordWork(tx, input, 'hold')
    await tx.orderEvent.create({ data: { orderId, status: 'CUSTOMER_ACTION_REQUIRED', note: 'رسیدگی سفارش موقتاً متوقف شده و در زمان تعیین‌شده پیگیری می‌شود', visible: false, actorId: input.actorId } })
    if (order.userId !== null) await createInboxEvent({ userId: order.userId, kind: 'ORDER_STATUS', dedupeKey: `store-expert-hold:${orderId}:${newVersion}`, titleEn: 'Your order is being handled', titleFa: `وضعیت سفارش ${orderId.toLocaleString('fa-IR')}`, bodyEn: 'The specialist paused work and will follow up by the scheduled time.', bodyFa: 'رسیدگی سفارش موقتاً متوقف شده و در زمان تعیین‌شده پیگیری می‌شود.', href: `/dashboard/orders/${orderId}` }, tx)
    return { version: newVersion, status: 'HELD', holdReason: reason, holdUntil: holdUntil.toISOString() }
  }
  return transaction ? write(transaction) : db.$transaction(write, { isolationLevel: 'Serializable' })
}

export async function resumeExpertWork(input: CommandAudit & { orderId: number; actorId: number; scope: OrderWorkScope; version: unknown }) {
  const orderId = parseWorkId(input.orderId), version = Number(input.version)
  if (!Number.isSafeInteger(version) || version < 1) throw new StoreError('نسخهٔ روند معتبر نیست')
  return db.$transaction(async tx => {
    const { work } = await workForUpdate(tx, orderId, input.actorId, input.scope)
    if (work.version !== version || work.status !== 'HELD') throw new StoreError('روند سفارش هم‌زمان تغییر کرده یا متوقف نیست', 409, 'CONFLICT')
    const newVersion = await claimWork(tx, work, 'HELD', { status: 'ACTIVE', holdReason: '', holdUntil: null, heldAt: null, followupNotifiedAt: null })
    await recordWork(tx, input, 'resume')
    return { version: newVersion, status: 'ACTIVE' }
  }, { isolationLevel: 'Serializable' })
}

/** Called by canonical order completion before the delivery transition is claimed. */
export async function assertExpertWorkCanComplete(tx: Prisma.TransactionClient, orderId: number) {
  await (await import('@/modules/store/server/input-amendments')).assertInputAmendmentsResolved(tx, orderId)
  const [work, order] = await Promise.all([
    tx.storeExpertWork.findUnique({ where: { orderId } }) as Promise<Work | null>,
    tx.order.findUnique({ where: { id: orderId }, select: { productId: true } }),
  ])
  if (!order) throw new StoreError('سفارش پیدا نشد', 404, 'ORDER_NOT_FOUND')
  if (!work) {
    const policy = normalizeExpertOperationsPolicy(await readJsonSetting('store.expert-operations.v1', tx))
    const template = policy.templates.find(template => template.productId === order.productId)
    if (template?.steps.length) throw new StoreError('روند کارشناس هنوز تکمیل نشده است', 409, 'EXPERT_WORK_REQUIRED')
    await tx.order.updateMany({ where: { id: orderId, storeWorkStartedAt: null }, data: { storeWorkStartedAt: new Date() } })
    if (template) await tx.storeExpertWork.create({ data: { orderId, template: '[]', status: 'READY_TO_DELIVER', warrantyDays: template.warrantyDays, warrantyTerms: template.warrantyTerms } })
    return true // Existing orders without a configured procedure keep their established completion path.
  }
  const steps = stepsOf(work.template)
  if (work.status !== 'READY_TO_DELIVER' || work.holdUntil !== null || work.stepIndex < steps.length || (!steps.length && work.warrantyDays === 0 && !work.warrantyTerms)) throw new StoreError('همهٔ مرحله‌های روند باید پیش از تحویل تکمیل شوند', 409, 'EXPERT_WORK_INCOMPLETE')
  return true
}

/** Called in the same transaction after the canonical delivery transition claims the Order. */
export async function markExpertWorkComplete(tx: Prisma.TransactionClient, orderId: number) {
  const work = await tx.storeExpertWork.findUnique({ where: { orderId } }) as Work | null
  if (!work) return false
  const completed = await tx.storeExpertWork.updateMany({ where: { orderId, version: work.version, status: 'READY_TO_DELIVER' }, data: { version: { increment: 1 }, status: 'COMPLETED', holdReason: '', holdUntil: null } })
  if (completed.count !== 1) throw new StoreError('روند سفارش هم‌زمان تغییر کرد؛ صفحه را تازه کنید', 409, 'CONFLICT')
  return true
}

export async function runExpertOperationFollowups(now = new Date()) {
  if (!await isModuleEnabled('store')) return { notified: 0 }
  const due = await db.storeExpertWork.findMany({ where: { status: 'HELD', holdUntil: { lte: now }, followupNotifiedAt: null }, orderBy: { holdUntil: 'asc' }, take: 200, include: { order: { select: { assigneeId: true, status: true, userId: true, productDelivery: { select: { status: true } } } } } })
  let notified = 0
  for (const work of due) {
    if (!work.order.assigneeId || work.order.status !== 'PAID' || !work.order.productDelivery || !ACTIVE_DELIVERY.includes(work.order.productDelivery.status)) continue
    const result = await db.$transaction(async tx => {
      const claim = await tx.storeExpertWork.updateMany({ where: { orderId: work.orderId, version: work.version, status: 'HELD', holdUntil: { lte: now }, followupNotifiedAt: null }, data: { followupNotifiedAt: now } })
      if (claim.count !== 1) return false
      await createInboxEvent({ userId: work.order.assigneeId!, kind: 'STORE_EXPERT_FOLLOWUP', dedupeKey: `store-expert-followup:${work.orderId}:${work.version}`, titleEn: 'Order follow-up is due', titleFa: `زمان پیگیری سفارش ${work.orderId.toLocaleString('fa-IR')} رسیده است`, bodyEn: 'Review the customer conversation and decide the next step.', bodyFa: 'گفت‌وگوی سفارش را بررسی و مرحلهٔ بعد را مشخص کنید.', href: `/admin/store/orders/${work.orderId}` }, tx)
      return true
    })
    if (result) notified += 1
  }
  return { notified }
}

/** Guard queued/SMS delivery after a hold is resumed, reassigned, completed or the Store is disabled. */
export async function expertOperationNoticeCurrent(event: { userId: number; kind: string; dedupeKey: string }, now = new Date()) {
  if (!['ORDER_STATUS', 'STORE_EXPERT_FOLLOWUP'].includes(event.kind)) return true
  if (!await isModuleEnabled('store')) return false
  const expressAssignment = /^store-express-assign:(\d+)$/.exec(event.dedupeKey)
  if (expressAssignment) {
    const orderId = Number(expressAssignment[1])
    return Number.isSafeInteger(orderId) && !!await db.storeExpressSlot.count({
      where: { orderId, expertId: event.userId, order: { assigneeId: event.userId, status: 'PAID' } },
    })
  }
  const hold = /^store-expert-hold:(\d+):(\d+)$/.exec(event.dedupeKey)
  const followup = /^store-expert-followup:(\d+):(\d+)$/.exec(event.dedupeKey)
  if (!hold && !followup) return true
  const orderId = Number((hold || followup)![1]), version = Number((hold || followup)![2])
  if (!Number.isSafeInteger(orderId) || !Number.isSafeInteger(version)) return false
  const work = await db.storeExpertWork.findUnique({ where: { orderId }, include: { order: { select: { userId: true, assigneeId: true, status: true, productDelivery: { select: { status: true } } } } } })
  if (!work || work.version !== version || work.status !== 'HELD' || !work.holdUntil || work.order.status !== 'PAID' || !['PENDING', 'PROCESSING'].includes(work.order.productDelivery?.status || '')) return false
  if (hold) return work.order.userId === event.userId
  return work.followupNotifiedAt !== null && work.holdUntil <= now && work.order.assigneeId === event.userId
}

/** Trusted scheduler entry: it must supply a canonical manager UserId for OrderEvent/audit attribution. */
export async function runExpertAutoAssignment(actorId: number, limit = 50) {
  if (!await isModuleEnabled('store')) return { assigned: 0, skipped: 0 }
  const user = await db.user.findUnique({ where: { id: actorId }, select: { role: true, status: true, erasedAt: true, roleId: true, roleRef: { select: { permissions: true } } } })
  if (!user || !staffHasOrderAccess(user) || (user.roleId !== null && !parsePermissions(user.roleRef?.permissions || '').includes('orders.manage'))) throw new StoreError('تخصیص خودکار به هویت فعال مدیر سفارش‌ها نیاز دارد', 403, 'MANAGER_REQUIRED')
  const policy = normalizeExpertOperationsPolicy(await readJsonSetting('store.expert-operations.v1'))
  if (!policy.autoAssign) return { assigned: 0, skipped: 0 }
  const orders = await db.order.findMany({ where: { status: 'PAID', assigneeId: null, productId: { not: null }, ...EXPERT_ASSIGNMENT_SCOPE }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: Math.max(1, Math.min(200, Math.trunc(limit))), select: { id: true } })
  let assigned = 0, skipped = 0
  for (const order of orders) {
    try { await autoAssignExpertOrder({ orderId: order.id, scope: { actorId, manager: true } }); assigned += 1 }
    catch { skipped += 1 }
  }
  return { assigned, skipped }
}

/** The manager who enabled this setting is revalidated on every scheduled run. */
export async function runConfiguredExpertAutoAssignment(limit = 50) {
  if (!await isModuleEnabled('store')) return { assigned: 0, skipped: 0 }
  const policy = normalizeExpertOperationsPolicy(await readJsonSetting('store.expert-operations.v1'))
  if (!policy.autoAssign || !policy.autoAssignActorId) return { assigned: 0, skipped: 0 }
  return runExpertAutoAssignment(policy.autoAssignActorId, limit)
}
