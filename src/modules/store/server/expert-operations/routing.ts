import type { Prisma } from '@prisma/client'
import { parsePermissions } from '@/modules/identity/rbac'
import { StoreError } from '@/modules/store/domain/store'
import { normalizeExpertOperationsPolicy, parseExpertJson, parseExpertProductIds, type ExpertStep, type ServiceCapacity } from '@/modules/store/domain/expert-operations'
import { readJsonSetting } from '@/modules/settings/server'
import { EXPERT_ASSIGNMENT_SCOPE, expertProductId } from '@/modules/store/server/order-conversation/scope'
import { auditAdminStrict } from '@/platform/audit/server'
import type { NextRequest } from 'next/server'
import { normalizeExpertProfile } from '@/modules/store/domain/expert-operations'
import { assignOrder, type OrderWorkScope } from '@/modules/store/server/order-work'
import { db } from '@/platform/database/prisma'

const ACTIVE_DELIVERY = ['PENDING', 'PROCESSING']
const STAFF_ACCESS = ['orders.manage', 'store.orders.handle']
const ACTIVE_CASES = { productDelivery: { is: { status: 'DELIVERED' } }, serviceCases: { some: { status: { in: ['OPEN', 'IN_PROGRESS'] } } } }
type Reader = Pick<Prisma.TransactionClient, 'user' | 'storeExpertProfile' | 'order' | 'setting'>

export function staffHasOrderAccess(user: { role: string; status: string; erasedAt: Date | null; roleId: number | null; roleRef?: { permissions: string } | null }) {
  return user.role === 'ADMIN' && user.status === 'ACTIVE' && user.erasedAt === null && (user.roleId === null || parsePermissions(user.roleRef?.permissions || '').some(permission => STAFF_ACCESS.includes(permission)))
}

export async function listEligibleExperts(reader: Reader, options: { productId?: number; skill?: string; includeUnavailable?: boolean } = {}) {
  const [users, profiles] = await Promise.all([
    reader.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE', erasedAt: null }, select: { id: true, name: true, email: true, role: true, status: true, erasedAt: true, roleId: true, roleRef: { select: { nameFa: true, permissions: true } } }, orderBy: { id: 'asc' } }),
    reader.storeExpertProfile.findMany(),
  ])
  const userById = new Map(users.filter(staffHasOrderAccess).map(user => [user.id, user]))
  const profileById = new Map(profiles.map(profile => [profile.userId, profile]))
  const now = new Date()
  const eligible = []
  for (const [userId, user] of userById) {
    const profile = profileById.get(userId)
    if (!profile) continue
    const skills = parseExpertJson(profile.skills)
    const products = parseExpertProductIds(profile.productIds)
    const onLease = profile.presence === 'AVAILABLE' && !!profile.availableUntil && profile.availableUntil > now
    const capable = (!options.productId || products.length === 0 || products.includes(options.productId)) && (!options.skill || skills.includes(options.skill))
    if (!capable || (!options.includeUnavailable && !onLease)) continue
    const [activeOrders, activeCases] = await Promise.all([
      reader.order.count({ where: { assigneeId: userId, status: 'PAID', ...EXPERT_ASSIGNMENT_SCOPE } }),
      reader.order.count({ where: { assigneeId: userId, status: 'PAID', ...ACTIVE_CASES } }),
    ])
    const workload = activeOrders + activeCases
    eligible.push({
      userId, name: user.name || user.email || `کارشناس ${userId}`,
      role: user.roleId === null ? 'مدیر کل سایت' : user.roleRef?.nameFa || 'کارشناس سفارش',
      presence: profile.presence, availableUntil: profile.availableUntil?.toISOString() ?? null,
      capacity: profile.capacity, workload, skills, productIds: products,
      lastAssignedAt: profile.lastAssignedAt?.toISOString() ?? null,
    })
  }
  return eligible.sort((a, b) => (a.workload / a.capacity) - (b.workload / b.capacity) || (a.lastAssignedAt ?? '').localeCompare(b.lastAssignedAt ?? '') || a.userId - b.userId)
}

/** Project only a coarse public state from the same workload and eligibility used for routing. */
export async function serviceCapacity(productId: number, reader: Reader = db, now = new Date()): Promise<ServiceCapacity | null> {
  const policy = normalizeExpertOperationsPolicy(await readJsonSetting('store.expert-operations.v1', reader))
  const template = policy.templates.find(row => row.productId === productId)
  if (!template?.showCapacity) return null
  const skill = template.steps[0]?.skill
  if (!skill) return 'UNKNOWN'
  const profiles = await reader.storeExpertProfile.findMany({
    where: { presence: 'AVAILABLE', availableUntil: { gt: now }, user: { role: 'ADMIN', status: 'ACTIVE', erasedAt: null } },
    select: {
      userId: true, productIds: true, skills: true, capacity: true,
      user: { select: { role: true, status: true, erasedAt: true, roleId: true, roleRef: { select: { permissions: true } } } },
    },
    orderBy: { userId: 'asc' }, take: 201,
  })
  if (profiles.length > 200) return 'UNKNOWN'
  const eligible = profiles.filter(profile => {
    const products = parseExpertProductIds(profile.productIds)
    return staffHasOrderAccess(profile.user) && (!products.length || products.includes(productId)) && parseExpertJson(profile.skills).includes(skill)
  })
  if (!eligible.length) return 'UNKNOWN'
  const base = { assigneeId: { in: eligible.map(profile => profile.userId) }, status: 'PAID' }
  const totals = await Promise.all([
    reader.order.groupBy({ by: ['assigneeId'], where: { ...base, ...EXPERT_ASSIGNMENT_SCOPE }, _count: { _all: true } }),
    reader.order.groupBy({ by: ['assigneeId'], where: { ...base, ...ACTIVE_CASES }, _count: { _all: true } }),
  ])
  const workload = new Map<number, number>()
  for (const row of totals.flat()) {
    if (row.assigneeId !== null) workload.set(row.assigneeId, (workload.get(row.assigneeId) ?? 0) + row._count._all)
  }
  return eligible.some(profile => (workload.get(profile.userId) ?? 0) < profile.capacity) ? 'AVAILABLE' : 'QUEUED'
}

export async function assertExpertAssignment(tx: Prisma.TransactionClient, input: { orderId: number; targetId: number; actorId: number; manager: boolean; requiredSkill?: string; overrideReason?: string }) {
  const foundOrder = await tx.order.findFirst({ where: { id: input.orderId, status: 'PAID', productId: { not: null }, ...EXPERT_ASSIGNMENT_SCOPE }, select: { productId: true, assigneeId: true, lines: { select: { kind: true, productId: true, deliveryMode: true, product: { select: { digitalMode: true, codesWhenEmpty: true } } } } } })
  const order = foundOrder ? { ...foundOrder, productId: expertProductId(foundOrder) } : null
  if (!order || order.productId === null) return { enforced: false as const }
  const user = await tx.user.findUnique({ where: { id: input.targetId }, select: { role: true, status: true, erasedAt: true, roleId: true, roleRef: { select: { permissions: true } } } })
  if (!user || !staffHasOrderAccess(user)) throw new StoreError('کارشناس فعال با دسترسی سفارش انتخاب کنید', 400, 'EXPERT_NOT_ELIGIBLE')

  const [rawPolicy, profilesCount] = await Promise.all([
    readJsonSetting('store.expert-operations.v1', tx),
    tx.storeExpertProfile.count(),
  ])
  const policy = normalizeExpertOperationsPolicy(rawPolicy)
  const template = policy.templates.find(row => row.productId === order.productId)
  const configured = profilesCount > 0 || !!template || policy.autoAssign
  if (!configured) return { order, targetId: input.targetId, enforced: false as const }

  // Serialize all assignments competing for this expert before counting workload.
  await tx.$queryRaw`SELECT "userId" FROM "StoreExpertProfile" WHERE "userId" = ${input.targetId} FOR UPDATE`
  const profile = await tx.storeExpertProfile.findUnique({ where: { userId: input.targetId } })
  if (!profile) throw new StoreError('برای این کارشناس وضعیت و ظرفیت را تنظیم کنید', 409, 'EXPERT_PROFILE_REQUIRED')
  const now = new Date()
  const leased = profile.presence === 'AVAILABLE' && profile.availableUntil !== null && profile.availableUntil > now
  const products = parseExpertProductIds(profile.productIds)
  const skills = parseExpertJson(profile.skills)
  if ((order.assigneeId !== input.targetId && !leased) || (products.length > 0 && !products.includes(order.productId))) throw new StoreError('این کارشناس اکنون برای این محصول در دسترس نیست', 409, 'EXPERT_UNAVAILABLE')
  const frozen = await tx.storeExpertWork.findUnique({ where: { orderId: input.orderId } })
  const steps = frozen ? JSON.parse(frozen.template) as ExpertStep[] : template?.steps || []
  const requiredSkill = input.requiredSkill ?? steps[frozen?.stepIndex || 0]?.skill
  if (requiredSkill && !skills.includes(requiredSkill)) throw new StoreError('مهارت این مرحله با کارشناس انتخاب‌شده سازگار نیست', 409, 'EXPERT_SKILL_MISMATCH')
  const [activeOrders, activeCases] = await Promise.all([
    tx.order.count({ where: { assigneeId: input.targetId, status: 'PAID', ...EXPERT_ASSIGNMENT_SCOPE } }),
    tx.order.count({ where: { assigneeId: input.targetId, status: 'PAID', ...ACTIVE_CASES } }),
  ])
  const workload = activeOrders + activeCases
  if (order.assigneeId !== input.targetId && workload >= profile.capacity) throw new StoreError('ظرفیت این کارشناس تکمیل است', 409, 'EXPERT_CAPACITY')
  if (input.overrideReason && !input.manager) throw new StoreError('ثبت استثنا فقط با مدیر سفارش‌ها است', 403, 'MANAGER_REQUIRED')
  return { order, targetId: input.targetId, enforced: true as const, profile, workload, template }
}

export async function suggestExpertForOrder(reader: Reader, input: { orderId: number; requiredSkill?: string }) {
  const foundOrder = await reader.order.findFirst({ where: { id: input.orderId, status: 'PAID', productId: { not: null }, ...EXPERT_ASSIGNMENT_SCOPE }, select: { productId: true, assigneeId: true, lines: { select: { kind: true, productId: true, deliveryMode: true, product: { select: { digitalMode: true, codesWhenEmpty: true } } } } } })
  const order = foundOrder ? { ...foundOrder, productId: expertProductId(foundOrder) } : null
  if (!order || order.productId === null) throw new StoreError('سفارش مجازیِ در حال انجام پیدا نشد', 404, 'ORDER_NOT_FOUND')
  return listEligibleExperts(reader, { productId: order.productId, skill: input.requiredSkill }).then(experts => experts.filter(expert => expert.workload < expert.capacity))
}

export function stepForTemplate(template: { steps: ExpertStep[] } | undefined, index = 0) { return template?.steps[index] ?? null }

export async function saveExpertProfile(input: {
  req: NextRequest; actor: { id: number; email: string }; actorName?: string | null
  manager: boolean; userId: unknown; presence: unknown; availableUntil?: unknown
  capacity?: unknown; skills?: unknown; productIds?: unknown; revision?: unknown
}) {
  const userId = Number(input.userId)
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new StoreError('شناسهٔ کارشناس معتبر نیست')
  if (!input.manager && userId !== input.actor.id) throw new StoreError('فقط مدیر سفارش‌ها می‌تواند پروفایل دیگران را تغییر دهد', 403, 'MANAGER_REQUIRED')
  if (!input.manager && (input.capacity !== undefined || input.skills !== undefined || input.productIds !== undefined)) throw new StoreError('فقط مدیر سفارش‌ها می‌تواند ظرفیت و مهارت‌های کارشناس را تغییر دهد', 403, 'MANAGER_REQUIRED')
  return db.$transaction(async tx => {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { role: true, status: true, erasedAt: true, roleId: true, roleRef: { select: { permissions: true } } } })
    if (!user || !staffHasOrderAccess(user)) throw new StoreError('کارشناس فعال با دسترسی سفارش پیدا نشد', 404, 'EXPERT_NOT_ELIGIBLE')
    const prior = await tx.storeExpertProfile.findUnique({ where: { userId } })
    let normalized
    try { normalized = normalizeExpertProfile({
      presence: input.presence ?? prior?.presence ?? 'OFFLINE',
      availableUntil: input.availableUntil === undefined ? prior?.availableUntil ?? null : input.availableUntil,
      capacity: input.capacity ?? prior?.capacity ?? 3,
      skills: input.skills ?? (prior ? parseExpertJson(prior.skills) : []),
      productIds: input.productIds ?? (prior ? parseExpertProductIds(prior.productIds) : []),
    }) } catch (error) { throw new StoreError(error instanceof Error ? error.message : 'پروفایل معتبر نیست', 422) }
    if (prior) {
      const expected = typeof input.revision === 'string' ? new Date(input.revision) : null
      if (!expected || !Number.isFinite(expected.getTime()) || expected.getTime() !== prior.updatedAt.getTime()) throw new StoreError('پروفایل هم‌زمان تغییر کرد؛ صفحه را تازه کنید', 409, 'CONFLICT')
      const changed = await tx.storeExpertProfile.updateMany({ where: { userId, updatedAt: expected }, data: {
        presence: normalized.presence, availableUntil: normalized.availableUntil,
        ...(normalized.capacity !== undefined ? { capacity: normalized.capacity } : {}),
        ...(normalized.skills ? { skills: JSON.stringify(normalized.skills) } : {}),
        ...(normalized.productIds ? { productIds: JSON.stringify(normalized.productIds) } : {}),
      } })
      if (changed.count !== 1) throw new StoreError('پروفایل هم‌زمان تغییر کرد؛ صفحه را تازه کنید', 409, 'CONFLICT')
    } else {
      if (input.revision !== undefined && input.revision !== null && input.revision !== '') throw new StoreError('پروفایل هم‌زمان ساخته شد؛ صفحه را تازه کنید', 409, 'CONFLICT')
      await tx.storeExpertProfile.create({ data: {
        userId, presence: normalized.presence, availableUntil: normalized.availableUntil,
        capacity: normalized.capacity ?? 3, skills: JSON.stringify(normalized.skills ?? []), productIds: JSON.stringify(normalized.productIds ?? []),
      } })
    }
    const profile = await tx.storeExpertProfile.findUniqueOrThrow({ where: { userId } })
    await auditAdminStrict({ req: input.req, actor: { id: input.actor.id, email: input.actor.email }, action: prior ? 'store.expert.profile.update' : 'store.expert.profile.create', targetType: 'store_expert_profile', targetId: userId, metadata: { presence: profile.presence, capacity: profile.capacity, skillCount: parseExpertJson(profile.skills).length, productCount: parseExpertProductIds(profile.productIds).length } }, tx)
    return { userId, presence: profile.presence, availableUntil: profile.availableUntil?.toISOString() ?? null, capacity: profile.capacity, skills: parseExpertJson(profile.skills), productIds: parseExpertProductIds(profile.productIds), updatedAt: profile.updatedAt.toISOString() }
  }, { isolationLevel: 'Serializable' }).catch(error => {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') throw new StoreError('پروفایل هم‌زمان ساخته شد؛ صفحه را تازه کنید', 409, 'CONFLICT')
    throw error
  })
}

export async function autoAssignExpertOrder(input: { orderId: number; scope: OrderWorkScope }) {
  if (!input.scope.manager) throw new StoreError('تخصیص خودکار سفارش فقط با مدیر سفارش‌ها است', 403, 'MANAGER_REQUIRED')
  const foundOrder = await db.order.findFirst({
    where: { id: input.orderId, status: 'PAID', assigneeId: null, productId: { not: null }, ...EXPERT_ASSIGNMENT_SCOPE },
    select: { id: true, productId: true, assigneeId: true, lines: { select: { kind: true, productId: true, deliveryMode: true, product: { select: { digitalMode: true, codesWhenEmpty: true } } } } },
  })
  const order = foundOrder ? { ...foundOrder, productId: expertProductId(foundOrder) } : null
  if (!order || order.productId === null) throw new StoreError('سفارش مجازیِ بدون کارشناس پیدا نشد', 404, 'ORDER_NOT_FOUND')
  const policy = normalizeExpertOperationsPolicy(await readJsonSetting('store.expert-operations.v1'))
  if (!policy.autoAssign) throw new StoreError('تخصیص خودکار در تنظیمات خاموش است', 409, 'AUTO_ASSIGN_DISABLED')
  const template = policy.templates.find(row => row.productId === order.productId)
  const requiredSkill = template?.steps[0]?.skill
  const candidates = await suggestExpertForOrder(db, { orderId: order.id, requiredSkill })
  const selected = candidates[0]
  if (!selected) throw new StoreError('کارشناس در دسترس با ظرفیت و مهارت مناسب پیدا نشد', 409, 'NO_ELIGIBLE_EXPERT')
  await assignOrder(order.id, selected.userId, input.scope, {
    expert: { expectedAssigneeId: null },
    assignmentSkill: requiredSkill,
    beforeWrite: async () => {},
    commit: async () => {},
  })
  return { orderId: order.id, assigneeId: selected.userId, selected }
}
