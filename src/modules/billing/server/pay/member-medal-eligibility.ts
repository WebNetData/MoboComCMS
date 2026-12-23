import type { Prisma } from '@prisma/client'

/** Whether the current member owns an active MoboCom Pay merchant account. */
export async function hasActivePayMerchant(reader: Prisma.TransactionClient, userId: number) {
  const merchant = await reader.payMerchant.findFirst({
    where: { userId, status: 'ACTIVE', user: { status: 'ACTIVE', erasedAt: null } },
    select: { id: true },
  })
  return merchant !== null
}
