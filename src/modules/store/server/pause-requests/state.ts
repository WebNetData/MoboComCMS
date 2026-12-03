import type { Prisma, OrderPauseRequest } from '@prisma/client'
import { StoreError } from '@/modules/store/domain/store'
import { returnedLineQuantity } from '@/modules/store/domain/line-delivery'
import { ORDER_CONVERSATION_SCOPE, isMixedOrder } from '@/modules/store/server/order-conversation/scope'
import type { OrderPauseRequestsView, PauseRequestView } from '@/modules/store/domain/pause-requests'

export type PauseAccess = { userId: number } | { actorId: number; manager: boolean }
export async function paidPauseOrder(tx: Prisma.TransactionClient, orderId: number, access: PauseAccess) {
  const order = await tx.order.findFirst({ where: { id: orderId, productId: { not: null }, status: 'PAID', ...ORDER_CONVERSATION_SCOPE, invoice: { is: { status: 'PAID' } }, user: { is: { status: 'ACTIVE', erasedAt: null } }, productDelivery: { is: { status: { notIn: ['CANCELLED','RETURNED'] } } } }, select: {
    id: true, userId: true, assigneeId: true, invoice: { select: { userId: true } }, productDelivery: { select: { status: true } },
    expertWork: { select: { version: true, status: true, holdUntil: true } },
    lines: { select: { line: true, quantity: true, kind: true, deliveryMode: true, sellerId: true, sellerStatus: true, delivery: { select: { id: true } } } },
    returns: { where: { status: 'REFUNDED' }, select: { lines: true } },
  } })
  if (!order?.userId || order.invoice?.userId !== order.userId || 'userId' in access && access.userId !== order.userId) throw new StoreError('سفارش در دسترس نیست', 404)
  if ('actorId' in access && !access.manager && order.assigneeId !== access.actorId) throw new StoreError('این سفارش در دست شما نیست', 403)
  return order
}
export type PauseOrder = Awaited<ReturnType<typeof paidPauseOrder>>
export function pauseWindow(order: PauseOrder) {
  const pending = order.lines.some(line => line.kind === 'VIRTUAL' && line.deliveryMode === 'MANUAL' && line.sellerId === null && line.sellerStatus !== 'CANCELLED' && !line.delivery && returnedLineQuantity(line.line, line.quantity, order.returns) < line.quantity)
  return !!order.assigneeId && order.expertWork?.status === 'ACTIVE' && pending && (isMixedOrder(order.lines) || ['PENDING','PROCESSING'].includes(order.productDelivery?.status || ''))
}
export function pauseRequestView(row: OrderPauseRequest, order: PauseOrder, now: Date): PauseRequestView {
  const status = row.status === 'REQUESTED' ? row.expiresAt <= now ? 'EXPIRED' : !pauseWindow(order) && order.expertWork?.status !== 'HELD' ? 'OBSOLETE' : 'REQUESTED' : row.status
  return { id: row.id, version: row.version, reason: row.reason as PauseRequestView['reason'], until: row.untilAt.toISOString(), status: status as PauseRequestView['status'], createdAt: row.createdAt.toISOString(), expiresAt: row.expiresAt.toISOString(), decidedAt: row.decidedAt?.toISOString() || null, decisionReason: row.decisionReason as PauseRequestView['decisionReason'], appliedWorkVersion: row.appliedWorkVersion }
}
export async function pauseRequestsView(tx: Prisma.TransactionClient, order: PauseOrder, access: PauseAccess, now = new Date()): Promise<OrderPauseRequestsView> {
  const rows = await tx.orderPauseRequest.findMany({ where: { orderId: order.id }, orderBy: { id: 'desc' }, take: 10 })
  const requests = rows.map(row => pauseRequestView(row, order, now)), window = pauseWindow(order)
  const canDecide = 'actorId' in access && order.assigneeId === access.actorId
  return { version: 1, asOf: now.toISOString(), canRequest: 'userId' in access && window && rows.length < 10 && !requests.some(row => row.status === 'REQUESTED'), canDecide, canAccept: canDecide && window, work: order.expertWork ? { ...order.expertWork, holdUntil: order.expertWork.holdUntil?.toISOString() || null } : null, requests }
}
