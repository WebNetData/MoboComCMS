import type { Prisma } from '@prisma/client'
import { notificationCopyStatus, type NotificationCopyStatus } from '@/modules/notifications/domain/copy-status'

/** Caller supplies exact recipient and message-owned dedupe keys, never arbitrary job IDs. */
export async function smsCopyStatuses(client: Prisma.TransactionClient, userId: number, keys: string[]) {
  const details = await smsCopyDetails(client, userId, keys)
  return new Map<string, NotificationCopyStatus>([...details].map(([key, value]) => [key, value.status]))
}

export async function smsCopyDetails(client: Prisma.TransactionClient, userId: number, keys: string[]) {
  const notices = await client.userNotification.findMany({ where: { userId, dedupeKey: { in: keys.slice(0, 200) } }, select: { id: true, dedupeKey: true, smsJobKey: true } })
  const jobKey = (notice: typeof notices[number]) => notice.smsJobKey || `notification:${notice.id}:sms`
  const jobs = await client.backgroundJob.findMany({ where: { kind: 'notification.deliver', dedupeKey: { in: notices.map(jobKey) } }, select: { dedupeKey: true, status: true, result: true } })
  const byKey = new Map(jobs.map(job => [job.dedupeKey, job]))
  return new Map(notices.map(notice => [notice.dedupeKey, { status: notificationCopyStatus(byKey.get(jobKey(notice))), grouped: !!notice.smsJobKey }]))
}
