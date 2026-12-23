import { Prisma } from '@prisma/client'
import { bankAmountRange, type BaleCollectionPolicy } from '@/modules/billing/domain/pay-bale-collection'
import type { TransferMonitor } from '@/modules/billing/domain/pay-transfer-operations'
import { payUtcTimestamp } from '../utc-timestamp'

export const bankCapacitySampleLimit = 12

export async function bankCapacityPools(
  tx: Prisma.TransactionClient,
  policy: BaleCollectionPolicy,
  window?: { since: Date; now: Date },
): Promise<TransferMonitor['pools']> {
  const filter = window ? Prisma.sql`WHERE "createdAt" BETWEEN ${payUtcTimestamp(window.since)} AND ${payUtcTimestamp(window.now)}` : Prisma.empty
  const principals = await tx.$queryRaw<{ principalRial: bigint }[]>(Prisma.sql`
    SELECT "principalRial" FROM "PayBaleCollection" ${filter}
    GROUP BY "principalRial" ORDER BY max("createdAt") DESC, "principalRial" ASC LIMIT ${bankCapacitySampleLimit}
  `)
  return Promise.all(principals.map(async ({ principalRial }) => {
    const { first, last, capacity } = bankAmountRange(principalRial, policy)
    // Permanent reservations occupy the range across all banks, principals and statuses.
    const occupied = capacity ? await tx.payBaleCollection.count({ where: { collectedRial: { gte: first, lte: last } } }) : 0
    const remaining = Math.max(0, capacity - occupied)
    const state = remaining === 0 ? 'EXHAUSTED' : remaining <= Math.ceil(capacity / 10) ? 'LOW' : 'AVAILABLE'
    return { principalRial: principalRial.toString(), capacity, occupied, remaining, state }
  }))
}
