import type { Prisma } from '@prisma/client'
import { parsePermissions } from '@/modules/identity/rbac'
import { EXPERT_ASSIGNMENT_SCOPE } from '@/modules/store/server/order-conversation/scope'

const STAFF_ACCESS = ['orders.manage', 'store.orders.handle']
export const ACTIVE_CASES = {
  productDelivery: { is: { status: 'DELIVERED' } },
  serviceCases: { some: { status: { in: ['OPEN', 'IN_PROGRESS'] } } },
} satisfies Prisma.OrderWhereInput

export function staffHasOrderAccess(user: { role: string; status: string; erasedAt: Date | null; roleId: number | null; roleRef?: { permissions: string } | null }) {
  return user.role === 'ADMIN' && user.status === 'ACTIVE' && user.erasedAt === null &&
    (user.roleId === null || parsePermissions(user.roleRef?.permissions || '').some(permission => STAFF_ACCESS.includes(permission)))
}

export function activeExpressSlots(now: Date, expertId: number, ignoreOrderId?: number): Prisma.StoreExpressSlotWhereInput {
  return {
    expertId,
    ...(ignoreOrderId !== undefined && { orderId: { not: ignoreOrderId } }),
    OR: [
      { holdUntil: { gt: now }, order: { status: 'PENDING', OR: [{ invoice: null }, { invoice: { status: { in: ['DRAFT', 'UNPAID'] } } }] } },
      { compensatedAt: null, order: { AND: [
        { status: 'PAID', invoice: { status: 'PAID' } },
        { OR: [{ assigneeId: null }, { assigneeId: { not: expertId }, storeWorkStartedAt: null }] },
        { OR: [{ productDelivery: null }, EXPERT_ASSIGNMENT_SCOPE] },
      ] } },
    ],
  }
}

export async function expertWorkload(reader: Pick<Prisma.TransactionClient, 'order' | 'storeExpressSlot'>, expertId: number, now: Date, ignoreExpressOrder?: number) {
  const [assigned, cases, held] = await Promise.all([
    reader.order.count({ where: { assigneeId: expertId, status: 'PAID', ...EXPERT_ASSIGNMENT_SCOPE } }),
    reader.order.count({ where: { assigneeId: expertId, status: 'PAID', ...ACTIVE_CASES } }),
    reader.storeExpressSlot.count({ where: activeExpressSlots(now, expertId, ignoreExpressOrder) }),
  ])
  return assigned + cases + held
}
