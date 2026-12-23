import type { Prisma } from '@prisma/client'

/** Append a points movement and apply the same amount to the member account in its transaction. */
export async function recordPoints(tx: Prisma.TransactionClient, userId: number, points: number, kind: string, key: string, note: string, orderId: number | null = null) {
  const entry = await tx.loyaltyEntry.create({
    data: { userId, points, kind, note: note.slice(0, 200), orderId, idempotencyKey: key },
  })
  const earned = points > 0 && (kind === 'EARN_ORDER' || kind === 'BONUS')
  await tx.loyaltyAccount.upsert({
    where: { userId },
    create: { userId, balance: points, lifetime: earned ? points : 0 },
    update: { balance: { increment: points }, ...((earned || kind === 'REVERSE_ORDER') ? { lifetime: { increment: points } } : {}) },
  })
  return entry
}
