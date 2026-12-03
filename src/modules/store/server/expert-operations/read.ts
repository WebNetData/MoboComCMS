import type { Prisma } from '@prisma/client'
import { StoreError } from '@/modules/store/domain/store'
import { normalizeExpertOperationsPolicy, parseExpertJson, parseExpertProductIds, type ExpertStep } from '@/modules/store/domain/expert-operations'
import { db } from '@/platform/database/prisma'
import { readJsonSetting } from '@/modules/settings/server'
import { lockOrderWork, type OrderWorkScope } from '@/modules/store/server/order-work'
import { EXPERT_ASSIGNMENT_SCOPE, ORDER_CONVERSATION_SCOPE, expertProductId } from '@/modules/store/server/order-conversation/scope'
import { staffHasOrderAccess, suggestExpertForOrder } from './routing'
import { expressOrderStatus } from '@/modules/store/server/express-service'

type Step = ExpertStep
type Reader = Pick<Prisma.TransactionClient, 'order' | 'storeExpertWork' | 'storeExpertProfile' | 'storeExpressSlot' | 'user' | 'setting'>

const stepsOf = (raw: string): Step[] => {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((step): step is Step => !!step && typeof step === 'object' && typeof step.key === 'string' && typeof step.label === 'string' && typeof step.skill === 'string')
  } catch { return [] }
}

export function expertWorkView(work: { orderId: number; version: number; template: string; stepIndex: number; status: string; holdReason: string; holdUntil: Date | null; heldAt: Date | null; updatedAt: Date }) {
  const steps = stepsOf(work.template)
  const currentStep = steps[work.stepIndex] ?? null
  return {
    orderId: work.orderId, version: work.version, status: work.status,
    steps: steps.map((step, index) => ({ ...step, index, state: index < work.stepIndex || work.status === 'READY_TO_DELIVER' ? 'DONE' : index === work.stepIndex ? 'CURRENT' : 'WAITING' })),
    stepIndex: work.stepIndex, currentStep, holdReason: work.holdReason || '',
    holdUntil: work.holdUntil?.toISOString() ?? null, heldAt: work.heldAt?.toISOString() ?? null,
    updatedAt: work.updatedAt.toISOString(),
  }
}

export async function adminExpertWork(orderId: number, actorId: number, scope: OrderWorkScope, reader: Reader = db) {
  const foundOrder = await reader.order.findFirst({ where: { id: orderId, status: 'PAID', productId: { not: null }, ...EXPERT_ASSIGNMENT_SCOPE }, select: { assigneeId: true, productId: true, lines: { select: { kind: true, productId: true, deliveryMode: true, product: { select: { digitalMode: true, codesWhenEmpty: true } } } } } })
  const order = foundOrder ? { ...foundOrder, productId: expertProductId(foundOrder) } : null
  if (!order) throw new StoreError('سفارش مجازیِ در حال انجام پیدا نشد', 404, 'ORDER_NOT_FOUND')
  if (!scope.manager && order.assigneeId !== actorId) throw new StoreError('این سفارش به کارشناس دیگری سپرده شده است', 403, 'NOT_YOUR_WORK')
  const [work, policyRaw, express] = await Promise.all([
    reader.storeExpertWork.findUnique({ where: { orderId } }),
    readJsonSetting('store.expert-operations.v1', reader as Pick<Prisma.TransactionClient, 'setting'>),
    expressOrderStatus(reader, orderId),
  ])
  const template = normalizeExpertOperationsPolicy(policyRaw).templates.find(item => item.productId === order.productId)
  const steps = work ? stepsOf(work.template) : template?.steps ?? []
  const next = steps[(work?.stepIndex ?? 0) + 1]
  const candidates = next ? await suggestExpertForOrder(reader, { orderId, requiredSkill: next.skill }) : []
  return { assigneeId: order.assigneeId, work: work ? expertWorkView(work) : null, candidates, manager: scope.manager, express }
}

export async function customerExpertWork(orderId: number, userId: number) {
  const order = await db.order.findFirst({ where: { id: orderId, userId, status: 'PAID', productId: { not: null }, ...ORDER_CONVERSATION_SCOPE }, select: { id: true } })
  if (!order) throw new StoreError('سفارش پیدا نشد', 404, 'ORDER_NOT_FOUND')
  const [work, express] = await Promise.all([
    db.storeExpertWork.findUnique({ where: { orderId }, select: { template: true, stepIndex: true, status: true, holdReason: true, holdUntil: true, warrantyDays: true, warrantyTerms: true } }),
    expressOrderStatus(db, orderId),
  ])
  if (!work) return express ? { status: null, express } : null
  const steps = stepsOf(work.template)
  const current = steps[Math.min(work.stepIndex, Math.max(steps.length - 1, 0))]
  return {
    status: work.status,
    stage: current?.label ?? null,
    holdReason: work.status === 'HELD' ? work.holdReason : '',
    holdUntil: work.status === 'HELD' ? work.holdUntil?.toISOString() ?? null : null,
    warrantyDays: work.warrantyDays,
    warrantyTerms: work.warrantyTerms,
    express,
  }
}

export async function expertRoster(actorId: number, manager: boolean) {
  const where = manager ? { role: 'ADMIN', status: 'ACTIVE', erasedAt: null } : { id: actorId, role: 'ADMIN', status: 'ACTIVE', erasedAt: null }
  const users = await db.user.findMany({ where, select: { id: true, name: true, email: true, role: true, status: true, erasedAt: true, roleId: true, roleRef: { select: { permissions: true, nameFa: true } } }, orderBy: { id: 'asc' } })
  // Keep the roster constrained to canonical staff permissions; profile metadata never grants access.
  const experts = users.filter(staffHasOrderAccess)
  const profiles = await db.storeExpertProfile.findMany({ where: { userId: { in: experts.map(user => user.id) } } })
  const profileById = new Map(profiles.map(profile => [profile.userId, profile]))
  return { experts: experts.map(user => {
    const profile = profileById.get(user.id)
    return {
      userId: user.id, name: user.name || user.email || `کارشناس ${user.id}`,
      role: user.roleId === null ? 'مدیر کل سایت' : user.roleRef?.nameFa || 'کارشناس سفارش',
      profile: profile ? {
        presence: profile.presence, availableUntil: profile.availableUntil?.toISOString() ?? null,
        capacity: profile.capacity, skills: parseExpertJson(profile.skills),
        productIds: parseExpertProductIds(profile.productIds), updatedAt: profile.updatedAt.toISOString(),
      } : null,
    }
  }) }
}
