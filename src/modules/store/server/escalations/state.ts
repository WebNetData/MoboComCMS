import type { Prisma } from '@prisma/client'
import { StoreError } from '@/modules/store/domain/store'
import { returnedLineQuantity } from '@/modules/store/domain/line-delivery'
import type { EscalationView, OrderEscalationsView } from '@/modules/store/domain/escalations'
import { expertWorkView, listEligibleExperts } from '@/modules/store/server/expert-operations'
import { normalizeExpertOperationsPolicy } from '@/modules/store/domain/expert-operations'
import { readJsonSetting } from '@/modules/settings/server'
import { expertProductId, isMixedOrder } from '@/modules/store/server/order-conversation/scope'

export type EscalationAccess = { userId: number } | { managerId: number }
export async function paidEscalationOrder(tx: Prisma.TransactionClient, orderId: number, access: EscalationAccess) {
  const order = await tx.order.findFirst({ where: { id: orderId, productId: { not: null }, status: 'PAID', ...('userId' in access ? { userId: access.userId } : {}), invoice: { is: { status: 'PAID' } }, user: { is: { status: 'ACTIVE', erasedAt: null } } }, select: { id: true, productId: true, userId: true, assigneeId: true, invoice: { select: { userId: true } }, productDelivery: { select: { status: true } }, expertWork: true, lines: { select: { kind: true, productId: true, deliveryMode: true, sellerId: true, sellerStatus: true, line: true, quantity: true, delivery: { select: { id: true } } } }, returns: { where: { status: 'REFUNDED' }, select: { lines: true } } } })
  if (!order?.userId || order.invoice?.userId !== order.userId || !order.lines.some(line => line.kind === 'VIRTUAL' && line.deliveryMode === 'MANUAL' && line.sellerId === null)) throw new StoreError('سفارش دارای روند قابل بررسی پیدا نشد', 404)
  return { ...order, userId: order.userId }
}
export type EscalationOrder = Awaited<ReturnType<typeof paidEscalationOrder>>
export function escalationWorkOpen(order: EscalationOrder) {
  const pending = order.lines.some(line => line.kind === 'VIRTUAL' && line.deliveryMode === 'MANUAL' && line.sellerId === null && line.sellerStatus !== 'CANCELLED' && !line.delivery && returnedLineQuantity(line.line, line.quantity, order.returns) < line.quantity)
  return pending && order.expertWork?.status !== 'COMPLETED' && !!order.productDelivery && !['CANCELLED','RETURNED'].includes(order.productDelivery.status) && (isMixedOrder(order.lines) || ['PENDING','PROCESSING'].includes(order.productDelivery.status))
}
export async function escalationCandidates(tx: Prisma.TransactionClient, order: EscalationOrder) {
  if (!escalationWorkOpen(order)) return []
  const productId = expertProductId(order)
  if (!productId) return []
  const skill = order.expertWork ? expertWorkView(order.expertWork).currentStep?.skill : normalizeExpertOperationsPolicy(await readJsonSetting('store.expert-operations.v1', tx)).templates.find(row => row.productId === productId)?.steps[0]?.skill
  const candidates = await listEligibleExperts(tx, { productId, skill })
  return candidates.filter(row => row.userId !== order.assigneeId && row.workload < row.capacity).slice(0, 30).map(row => ({ id: row.userId, name: row.name }))
}
export async function escalationView(tx: Prisma.TransactionClient, order: EscalationOrder, access: EscalationAccess, now = new Date()): Promise<OrderEscalationsView> {
  const rows = await tx.orderEscalation.findMany({ where: { orderId: order.id }, orderBy: { id: 'desc' }, take: 5 })
  const requests: EscalationView[] = rows.map(row => ({ id: row.id, version: row.version, kind: row.kind as EscalationView['kind'], reason: row.reason as EscalationView['reason'], status: (row.status === 'REQUESTED' && row.expiresAt <= now ? 'EXPIRED' : row.status) as EscalationView['status'], createdAt: row.createdAt.toISOString(), expiresAt: row.expiresAt.toISOString(), decidedAt: row.decidedAt?.toISOString() || null, resolution: (row.resolution || null) as EscalationView['resolution'] }))
  const manager = 'managerId' in access, pending = requests.some(row => row.status === 'REQUESTED'), open = escalationWorkOpen(order)
  return { version: 1, asOf: now.toISOString(), canRequest: !manager && open && order.assigneeId !== null && rows.length < 5 && !pending, canDecide: manager, canReassign: manager && pending && open, current: manager ? { assigneeId: order.assigneeId, workVersion: order.expertWork?.version || null } : null, requests, candidates: manager && pending && open ? await escalationCandidates(tx, order) : [] }
}
