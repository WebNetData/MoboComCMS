import { db } from '@/platform/database/prisma'
import { StoreError } from '@/modules/store/domain/store'
import { MAX_INPUT_AMENDMENTS } from '@/modules/store/domain/input-amendments'
import { returnedLineQuantity } from '@/modules/store/domain/line-delivery'
import { amendmentWindow, editableInputs, paidAmendmentOrder } from './state'

export async function orderInputAmendments(orderId: number, access: { userId: number } | { actorId: number; manager: boolean }) {
  const order = await paidAmendmentOrder(db, orderId, 'userId' in access ? access.userId : undefined)
  if ('actorId' in access && !access.manager && order.assigneeId !== access.actorId) throw new StoreError('فقط کارشناس فعلی به مشخصات این سفارش دسترسی دارد', 403)
  const rows = await db.orderInputAmendment.findMany({ where: { orderId }, orderBy: { id: 'desc' }, take: MAX_INPUT_AMENDMENTS })
  const now = new Date(), window = amendmentWindow(order), hasCapacity = rows.length < MAX_INPUT_AMENDMENTS
  return {
    canDecide: 'actorId' in access,
    beforeStart: window,
    limit: MAX_INPUT_AMENDMENTS,
    lines: order.lines.filter(line => line.kind === 'VIRTUAL' && line.deliveryMode === 'MANUAL' && line.sellerId === null).map(line => ({
      lineId: line.id, name: line.name, inputVersion: line.inputVersion,
      canRequest: window && hasCapacity && !line.delivery && line.sellerStatus !== 'CANCELLED' && returnedLineQuantity(line.line, line.quantity, order.returns) === 0 && !line.inputsErasedAt && !!line.inputs && !rows.some(row => row.lineId === line.id && row.status === 'REQUESTED' && row.expiresAt > now),
      fields: line.inputsErasedAt ? [] : editableInputs(line.inputs),
    })),
    requests: rows.map(row => ({
      id: row.id, lineId: row.lineId, version: row.version, baseInputVersion: row.baseInputVersion, reason: row.reason,
      status: row.status === 'REQUESTED' && row.expiresAt <= now ? 'EXPIRED' : row.status,
      createdAt: row.createdAt.toISOString(), expiresAt: row.expiresAt.toISOString(), decidedAt: row.decidedAt?.toISOString() || null,
      original: row.erasedAt ? [] : editableInputs(row.originalInputs), proposed: row.erasedAt ? [] : editableInputs(row.proposedInputs),
      canDecide: 'actorId' in access && window && row.status === 'REQUESTED' && row.expiresAt > now && !row.erasedAt,
      canCancel: 'userId' in access && row.status === 'REQUESTED' && row.expiresAt > now,
    })),
  }
}
export type OrderInputAmendments = Awaited<ReturnType<typeof orderInputAmendments>>
