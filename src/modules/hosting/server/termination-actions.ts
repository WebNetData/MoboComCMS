import type { Prisma } from '@prisma/client'

export const terminatedActionDetail = 'با حذف سرویس، این عملیات لغو شد'

export function cancelWaitingServiceActions(tx: Prisma.TransactionClient, serviceId: number, terminatedAt: Date) {
  return tx.hostingAction.updateMany({
    where: { serviceId, status: 'WAITING' },
    data: { status: 'FAILED', finishedAt: terminatedAt, detail: terminatedActionDetail },
  })
}
