import type { Prisma } from '@prisma/client'

/** Whether the member currently owns a delivered cloud service. */
export async function hasActiveCloudService(reader: Prisma.TransactionClient, userId: number) {
  const service = await reader.hostingService.findFirst({
    where: { userId, status: 'ACTIVE', startedAt: { not: null }, terminatedAt: null },
    select: { id: true },
  })
  return service !== null
}
