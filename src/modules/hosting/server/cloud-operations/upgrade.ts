import type { Prisma } from '@prisma/client'
import { config } from './common'

type Target = { id: number; userId: number; productId: number }

// One applied upgrade is the authority for one resize, independently of browser request keys.
export async function appliedUpgrade(tx: Prisma.TransactionClient, service: Target) {
  const latest = await tx.hostingAction.findFirst({
    where: {
      serviceId: service.id,
      actorId: service.userId,
      kind: 'UPGRADE',
      idempotencyKey: { startsWith: 'addon:order:' },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  })
  if (latest?.status !== 'DONE') return null
  const orderId = Number(/^addon:order:([1-9]\d*)$/.exec(latest.idempotencyKey ?? '')?.[1])
  if (!Number.isSafeInteger(orderId) || orderId > 2147483647) return null
  const order = await tx.order.findFirst({
    where: { id: orderId, userId: service.userId, status: 'PAID', invoice: { userId: service.userId, status: 'PAID' } },
    select: { meta: true },
  })
  if (!order) return null
  const meta = config(order.meta)
  if (
    meta.kind !== 'hosting-addon' ||
    meta.addon !== 'UPGRADE' ||
    Number(meta.serviceId) !== service.id ||
    Number(meta.toProductId) !== service.productId
  )
    return null
  return orderId
}

export function completedUpgrade(tx: Prisma.TransactionClient, orderId: number) {
  return tx.hostingOperation.findFirst({
    where: { orderId, command: 'SYNC_PLAN', status: 'DONE' },
    orderBy: { createdAt: 'asc' },
  })
}
