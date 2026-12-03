import type { Prisma } from '@prisma/client'
import { readReadyFirstDispatch } from '@/modules/shipping/domain/physical-dispatch-plan'

export const dispatchOrderSelection = {
  meta: true,
  lines: {
    orderBy: { line: 'asc' },
    select: { line: true, kind: true, sellerId: true, purchaseInfo: true, name: true, quantity: true },
  },
} as const satisfies Prisma.OrderSelect

export async function orderDispatchPlan(tx: Prisma.TransactionClient, orderId: number) {
  const order = await tx.order.findUnique({ where: { id: orderId }, select: dispatchOrderSelection })
  return order ? readReadyFirstDispatch(order.meta, order.lines) : null
}

export async function splitHandoffExists(tx: Prisma.TransactionClient, orderId: number) {
  const handedOff = await tx.shipmentParcel.findFirst({
    where: { shipment: { orderId }, OR: [{ shippedAt: { not: null } }, { status: { in: ['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'RETURNED'] } }] },
    select: { id: true },
  })
  return !!handedOff && !!await orderDispatchPlan(tx, orderId)
}
