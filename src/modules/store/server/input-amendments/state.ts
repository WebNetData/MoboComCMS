import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { StoreError } from '@/modules/store/domain/store'
import { editableAnswer } from '@/modules/store/domain/input-amendments'
import { openAnswers } from '@/modules/store/server/order-inputs'

export const amendmentInclude = {
  user: { select: { status: true, erasedAt: true } }, invoice: { select: { status: true } },
  expertWork: { select: { orderId: true } }, productDelivery: { select: { status: true } },
  returns: { where: { status: 'REFUNDED' }, select: { lines: true } },
  lines: { include: { delivery: { select: { id: true } } }, orderBy: { line: 'asc' } },
} satisfies Prisma.OrderInclude
export const paidAmendmentOrder = async (tx: Prisma.TransactionClient, orderId: number, userId?: number) => {
  const order = await tx.order.findFirst({ where: { id: orderId, ...(userId ? { userId } : {}), status: 'PAID', invoice: { is: { status: 'PAID' } }, user: { is: { status: 'ACTIVE', erasedAt: null } } }, include: amendmentInclude })
  if (!order?.userId) throw new StoreError('سفارش برای اصلاح مشخصات در دسترس نیست', 404)
  return order
}
export type AmendmentOrder = Awaited<ReturnType<typeof paidAmendmentOrder>>
export const editableInputs = (stored: string) => openAnswers(stored).filter(editableAnswer).map(({ key, label, kind, value }) => ({ key, label, kind, value }))
export function amendmentWindow(order: AmendmentOrder) {
  return !order.storeWorkStartedAt && !order.expertWork && order.productDelivery?.status === 'PENDING'
}

/** Caller holds the canonical Order lock. Existing start commands share it. */
export async function assertInputAmendmentsResolved(tx: Prisma.TransactionClient, orderId: number) {
  await tx.orderInputAmendment.updateMany({ where: { orderId, status: 'REQUESTED', expiresAt: { lte: new Date() } }, data: { status: 'EXPIRED', version: { increment: 1 }, originalInputs: '', proposedInputs: '', requestHash: '', erasedAt: new Date(), decidedAt: new Date() } })
  if (await tx.orderInputAmendment.count({ where: { orderId, status: 'REQUESTED' } })) throw new StoreError('ابتدا درخواست اصلاح مشخصات مشتری را بپذیرید یا رد کنید', 409, 'INPUT_AMENDMENT_PENDING')
}

export async function expireInputAmendments(now = new Date(), tx: Prisma.TransactionClient = db, orderId?: number) {
  // Expiry only removes an unusable proposal; acceptance separately checks the
  // deadline and both row/input claims, so this cleanup cannot revive it.
  return tx.orderInputAmendment.updateMany({ where: { ...(orderId ? { orderId } : {}), status: 'REQUESTED', expiresAt: { lte: now } }, data: { status: 'EXPIRED', version: { increment: 1 }, originalInputs: '', proposedInputs: '', requestHash: '', erasedAt: now, decidedAt: now } })
}
