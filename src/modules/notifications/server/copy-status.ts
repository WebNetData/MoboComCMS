import type { Prisma } from '@prisma/client'
import { notificationCopyStatus, type NotificationCopyStatus } from '@/modules/notifications/domain/copy-status'

/** Caller supplies exact recipient and message-owned dedupe keys, never arbitrary job IDs. */
export async function smsCopyStatuses(client: Prisma.TransactionClient, userId: number, keys: string[]) {
  const notices = await client.userNotification.findMany({ where: { userId, dedupeKey: { in: keys.slice(0, 200) } }, select: { id: true, dedupeKey: true } })
  const jobs = await client.backgroundJob.findMany({ where: { kind: 'notification.deliver', dedupeKey: { in: notices.map(notice => `notification:${notice.id}:sms`) } }, select: { dedupeKey: true, status: true, result: true } })
  const byKey = new Map(jobs.map(job => [job.dedupeKey, job]))
  return new Map<string, NotificationCopyStatus>(notices.map(notice => [notice.dedupeKey, notificationCopyStatus(byKey.get(`notification:${notice.id}:sms`))]))
}
