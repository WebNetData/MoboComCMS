import type { Prisma } from '@prisma/client'

/** Preserve frozen routing for work created before an audited destination swap. */
export async function bankCutoverAllowed(tx: Prisma.TransactionClient, bankAccountId: number, pinnedAt: Date, gatewayId?: number) {
  const swaps = await tx.auditLog.findMany({
    where: { targetType: 'mobocom-pay', targetId: String(bankAccountId), action: 'mobocom-pay.bank-replacement',
      createdAt: { gte: pinnedAt } },
    select: { metadata: true },
  })
  return swaps.some(({ metadata }) => {
    try {
      const change = JSON.parse(metadata)
      return gatewayId === undefined ? change.pool === true
        : Array.isArray(change.gateways) && change.gateways.includes(gatewayId)
    } catch { return false }
  })
}
