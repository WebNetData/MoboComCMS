import type { Prisma } from '@prisma/client'
import { ORDER_CONVERSATION_SCOPE, isMixedOrder } from '@/modules/store/server/order-conversation/scope'
import { customerOrderLineDeliveries } from '@/modules/store/server/line-delivery'
import { StoreError } from '@/modules/store/domain/store'

export async function ownedOrder(tx: Prisma.TransactionClient, orderId: number, userId?: number) {
  const order = await tx.order.findFirst({
    where: { id: orderId, status: 'PAID', invoice: { is: { status: 'PAID' } }, ...ORDER_CONVERSATION_SCOPE, ...(userId === undefined ? {} : { userId }) },
    select: {
      id: true, userId: true, assigneeId: true, updatedAt: true,
      assignee: { select: { role: true, status: true, erasedAt: true } },
      lines: { select: { kind: true } }, productDelivery: { select: { status: true } },
    },
  })
  if (!order || order.userId === null || !order.productDelivery) throw new StoreError('سفارش مجازی پرداخت‌شده پیدا نشد', 404, 'ORDER_NOT_FOUND')
  return order
}

/** Preserve the original window for all-virtual orders and eligible mixed lines. */
export async function requestWorkIsActive(tx: Prisma.TransactionClient, order: Awaited<ReturnType<typeof ownedOrder>>) {
  if (!isMixedOrder(order.lines)) return ['PENDING', 'PROCESSING'].includes(order.productDelivery?.status || '')
  if (['CANCELLED', 'RETURNED'].includes(order.productDelivery?.status || '')) return false
  const lines = await customerOrderLineDeliveries(order.userId!, order.id, false, tx)
  return lines.some(line => (line.mode === 'MANUAL' || line.mode === 'CODES' && line.staffFallback)
    && ['PENDING', 'PROCESSING', 'PARTIAL'].includes(line.status))
}

export const activeExpert = (order: Awaited<ReturnType<typeof ownedOrder>>) =>
  order.assignee?.role === 'ADMIN' && order.assignee.status === 'ACTIVE' && order.assignee.erasedAt === null
