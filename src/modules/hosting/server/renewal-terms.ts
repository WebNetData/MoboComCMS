import type { Prisma } from '@prisma/client'
import { cloudOrderMeta } from '@/modules/checkout/domain/surface'

export function renewalTermOrders(userId: number, dueAt: string): Prisma.OrderWhereInput {
  return { userId, AND: [{ meta: { contains: '"kind":"hosting-renewal"' } }, { meta: { contains: dueAt } }] }
}

export function matchesRenewalTerm(order: { meta: string }, serviceId: number, dueAt: string) {
  const meta = cloudOrderMeta(order.meta)
  return meta?.kind === 'hosting-renewal' && meta.serviceId === serviceId && meta.dueAt === dueAt
}

/** A confirmed payment can be waiting for its fulfilment job to extend the term. */
export async function hasUnappliedPaidRenewal(tx: Prisma.TransactionClient, serviceId: number, userId: number, dueAt: string) {
  const orders = await tx.order.findMany({
    where: { ...renewalTermOrders(userId, dueAt), status: 'PAID', invoice: { is: { userId, status: 'PAID' } } },
    select: { id: true, meta: true },
  })
  const keys = orders.filter(order => matchesRenewalTerm(order, serviceId, dueAt)).map(order => `renew:order:${order.id}`)
  if (!keys.length) return false
  const applied = await tx.hostingAction.count({ where: { serviceId, idempotencyKey: { in: keys } } })
  return applied < keys.length
}
