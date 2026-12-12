import type { Prisma } from '@prisma/client'

export async function payCollectionBank(tx: Prisma.TransactionClient, bankAccountIds: number[], assignedId?: number | null) {
  // Legacy automatic-only account pins without a card were never manual destinations.
  // The card picker cannot assign these. Deleted or inactive pins always fail closed.
  const legacyAutomaticOnly = assignedId != null && await tx.bankAccount.findFirst({
    where: { id: assignedId, active: true, archivedAt: null, collectionUse: 'MOBOCOM_PAY', cardNumber: '' },
    select: { id: true },
  })
  return tx.bankAccount.findFirst({
    where: {
      collectionUse: 'GENERAL', active: true, archivedAt: null,
      ...(bankAccountIds.length ? { id: { in: bankAccountIds } } : {}),
      // A pinned card must still be in the allowed pool. Never substitute another bank.
      ...(assignedId != null && !legacyAutomaticOnly && { AND: { id: assignedId, cardNumber: { not: '' } } }),
    },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  })
}
