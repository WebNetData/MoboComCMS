import type { Prisma } from '@prisma/client'
import { STORE_ASSIGNMENT_NOTE_PREFIX } from '@/modules/store/domain/order-events'
import { db } from '@/platform/database/prisma'
import { parsePermissions } from '@/modules/identity/rbac'
import { StoreError } from '@/modules/store/domain/store'
import { handoffExpertOrderTicket } from '@/modules/support/server/expert-order-ticket'
import { ACTIVE_MIXED_CONVERSATION_SCOPE, EXPERT_ASSIGNMENT_SCOPE, isMixedOrder } from './order-conversation/scope'

export type OrderWorkScope = { actorId: number; manager: boolean }
export const orderVisibility = (scope?: OrderWorkScope): Prisma.OrderWhereInput => !scope || scope.manager ? {} : { status: 'PAID', OR: [{ assigneeId: null }, { assigneeId: scope.actorId }] }

/** Locks the same Order row as assignment. A colleague cannot reassign between a check and a write. */
export async function lockOrderWork(tx: Prisma.TransactionClient, id: number, scope?: OrderWorkScope) {
  if (!scope) return // Existing internal callers remain manager-only through their own boundary.
  const row = await tx.order.findFirst({ where: { id, productId: { not: null } }, select: { assigneeId: true, status: true, updatedAt: true } })
  if (!row) throw new StoreError('سفارش پیدا نشد', 404, 'ORDER_NOT_FOUND')
  if (!scope.manager && (row.status !== 'PAID' || row.assigneeId !== scope.actorId)) throw new StoreError('ابتدا سفارش را بردارید؛ کار همکار دیگر در دسترس شما نیست', 403, 'NOT_YOUR_WORK')
  const held = await tx.order.updateMany({ where: { id, status: row.status, assigneeId: row.assigneeId, updatedAt: row.updatedAt }, data: { assigneeId: row.assigneeId, updatedAt: new Date(Math.max(Date.now(), row.updatedAt.getTime() + 1)) } })
  if (held.count !== 1) throw new StoreError('کارشناس سفارش هم‌زمان تغییر کرد؛ صفحه را تازه کنید', 409, 'CONFLICT')
}

export async function orderSpecialists(reader: Pick<Prisma.TransactionClient, 'user'> = db) {
  const rows = await reader.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE', erasedAt: null }, select: { id: true, name: true, roleId: true, roleRef: { select: { nameFa: true, permissions: true } }, _count: { select: { assignedOrders: { where: { status: 'PAID', productDelivery: { is: { status: { in: ['PENDING', 'PROCESSING', 'PACKED', 'SHIPPED'] } } } } } } } }, orderBy: { id: 'asc' } })
  return rows.filter(row => row.roleId == null || parsePermissions(row.roleRef?.permissions || '').some(p => p === 'orders.manage' || p === 'store.orders.handle')).map(row => ({ id: row.id, name: row.name || `کارشناس ${row.id}`, role: row.roleRef?.nameFa || 'مدیر کل سایت', open: row._count.assignedOrders }))
}

type AssignHooks = {
  beforeWrite: (tx: Prisma.TransactionClient) => Promise<void>
  commit: (tx: Prisma.TransactionClient, result: { id: number }) => Promise<void>
  expert?: { expectedAssigneeId: number | null }
  /** Trusted stage service only. HTTP assignment never accepts this flag. */
  handoff?: boolean
  assignmentSkill?: string
}

export async function assignOrder(id: number, target: unknown, scope: OrderWorkScope, hooks?: AssignHooks, transaction?: Prisma.TransactionClient) {
  const assigneeId = target === null ? null : Number(target)
  if (assigneeId !== null && (!Number.isSafeInteger(assigneeId) || assigneeId <= 0)) throw new StoreError('کارشناس نامعتبر است')
  if (!scope.manager && assigneeId !== scope.actorId && !hooks?.handoff) throw new StoreError('واگذاری یا آزادکردن سفارش فقط با مدیر سفارش‌ها است', 403)
  const write = async (tx: Prisma.TransactionClient) => {
    await hooks?.beforeWrite(tx)
    const row = await tx.order.findFirst({
      where: { id, productId: { not: null }, status: 'PAID', ...(hooks?.expert && { ...EXPERT_ASSIGNMENT_SCOPE, userId: { not: null } }) },
      select: { userId: true, assigneeId: true, updatedAt: true, lines: { select: { kind: true } }, productDelivery: { select: { status: true } } },
    })
    if (!row) throw new StoreError('سفارش پرداخت‌شده پیدا نشد', 404)
    if (hooks?.expert && hooks.expert.expectedAssigneeId !== row.assigneeId) throw new StoreError('کارشناس سفارش تغییر کرده است؛ صف را تازه کنید', 409, 'CONFLICT')
    const mixed = isMixedOrder(row.lines)
    const activeMixed = mixed && await tx.order.count({ where: { id, ...ACTIVE_MIXED_CONVERSATION_SCOPE } }) > 0
    if (!row.productDelivery || (activeMixed ? false : hooks?.expert ? !['PENDING', 'PROCESSING'].includes(row.productDelivery.status) : ['DELIVERED', 'CANCELLED', 'RETURNED'].includes(row.productDelivery.status))) throw new StoreError('این سفارش در صف انجام کار نیست', 409)
    if (!scope.manager && row.assigneeId && row.assigneeId !== scope.actorId) throw new StoreError('این سفارش در دست همکار دیگری است', 403)
    if (hooks?.handoff && (row.assigneeId !== scope.actorId || !assigneeId)) throw new StoreError('فقط کارشناس فعلی می‌تواند مرحله را تحویل دهد', 403)
    const locked = await tx.order.updateMany({ where: { id, status: 'PAID', assigneeId: row.assigneeId, updatedAt: row.updatedAt }, data: { updatedAt: new Date(Math.max(Date.now(), row.updatedAt.getTime() + 1)) } })
    if (locked.count !== 1) throw new StoreError('سفارش هم‌زمان تغییر کرد', 409, 'CONFLICT')
    if (assigneeId) {
      const user = await tx.user.findUnique({ where: { id: assigneeId }, select: { role: true, status: true, erasedAt: true, roleId: true, roleRef: { select: { permissions: true } } } })
      if (!user || user.role !== 'ADMIN' || user.status !== 'ACTIVE' || user.erasedAt || (user.roleId != null && !parsePermissions(user.roleRef?.permissions || '').some(p => p === 'orders.manage' || p === 'store.orders.handle'))) throw new StoreError('کارشناس فعال با دسترسی سفارش انتخاب کنید', 400)
      if (row.assigneeId !== assigneeId) await (await import('@/modules/store/server/expert-operations')).assertExpertAssignment(tx, { orderId: id, targetId: assigneeId, actorId: scope.actorId, manager: scope.manager, requiredSkill: hooks?.assignmentSkill })
    }
    const changed = await tx.order.updateMany({ where: { id, status: 'PAID', assigneeId: row.assigneeId }, data: { assigneeId } })
    if (changed.count !== 1) throw new StoreError('سفارش هم‌زمان به کارشناس دیگری سپرده شد', 409, 'CONFLICT')
    if (assigneeId && row.assigneeId !== assigneeId) await tx.storeExpertProfile.updateMany({ where: { userId: assigneeId }, data: { lastAssignedAt: new Date() } })
    if (row.assigneeId !== assigneeId) await tx.storeExpertWork.updateMany({ where: { orderId: id, status: 'HELD' }, data: { version: { increment: 1 }, followupNotifiedAt: null } })
    if (row.userId !== null) await handoffExpertOrderTicket(tx, { key: `store:${id}`, orderId: id, userId: row.userId }, row.assigneeId, assigneeId)
    if (row.assigneeId !== assigneeId) await tx.orderSecureRequest.updateMany({ where: { orderId: id, status: { in: ['OPEN', 'ANSWERED'] } }, data: { status: 'CANCELLED', encryptedValue: '' } })
    const event = await tx.orderEvent.create({ data: { orderId: id, status: 'ASSIGNED', note: assigneeId ? `${STORE_ASSIGNMENT_NOTE_PREFIX}${assigneeId}` : 'کارشناس سفارش برداشته شد', visible: false, actorId: scope.actorId } })
    await hooks?.commit(tx, event)
    return { assigneeId }
  }
  return transaction ? write(transaction) : db.$transaction(write, hooks ? { isolationLevel: 'Serializable' } : undefined)
}
