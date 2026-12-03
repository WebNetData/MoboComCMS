import { randomUUID } from 'node:crypto'
import type { Prisma, UserNotification } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { enqueue } from '@/modules/operations/server/queue'

export type SmsCoalesce = { key: string; seconds: number }
export function validSmsCoalesce(value: SmsCoalesce, kind: string) {
  return kind === 'TICKET_REPLY' && /^store-order:[1-9]\d{0,9}$/.test(value.key) && Number(value.key.split(':')[1]) <= 2147483647 && Number.isSafeInteger(value.seconds) && value.seconds >= 15 && value.seconds <= 120
}
/** Membership uses the existing queue row as its freeze boundary, not a second queue. */
export async function queueCoalescedSms(tx: Prisma.TransactionClient, notice: UserNotification, options: SmsCoalesce) {
  const orderId = Number(options.key.split(':')[1]), prefix = `notification:store-copy:${notice.userId}:${orderId}:`
  if (!await (await import('@/modules/store/server/order-notifications')).ordinaryStoreReplySource(tx, orderId, notice.userId, [notice.dedupeKey])) throw new Error('Invalid Store SMS source')
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${prefix}, 0))`
  const now = new Date() // Collection time follows any producer-lock wait.
  let job = await tx.backgroundJob.findFirst({ where: { kind: 'notification.deliver', dedupeKey: { startsWith: prefix }, status: 'QUEUED', attempts: 0, runAt: { gt: now } }, orderBy: { id: 'asc' } })
  if (job) {
    // The dispatcher claims the same row QUEUED→RUNNING. A producer committing
    // membership first holds its row lock; after RUNNING no producer can join.
    const claimed = await tx.backgroundJob.updateMany({ where: { id: job.id, status: 'QUEUED', attempts: 0, runAt: { gt: new Date() } }, data: { runAt: job.runAt } })
    if (claimed.count !== 1 || await tx.userNotification.count({ where: { userId: notice.userId, smsJobKey: job.dedupeKey } }) >= 200) job = null
  }
  if (!job) job = await enqueue('notification.deliver', { notificationId: notice.id, channel: 'sms' }, { dedupeKey: prefix + randomUUID(), runAt: new Date(now.getTime() + options.seconds * 1000) }, tx)
  if (!job.dedupeKey) throw new Error('Missing shared SMS intent')
  const attached = await tx.userNotification.updateMany({ where: { id: notice.id, userId: notice.userId, smsJobKey: null }, data: { smsJobKey: job.dedupeKey } })
  if (attached.count !== 1) throw new Error('SMS membership changed')
  return { ...notice, smsJobKey: job.dedupeKey }
}

/** Existing worker owns RUNNING and freezes membership before any provider I/O. */
export async function deliverCoalescedSms(notice: UserNotification, attempts: number) {
  const match = /^notification:store-copy:(\d+):(\d+):[a-f0-9-]{36}$/i.exec(notice.smsJobKey || '')
  if (!match || Number(match[1]) !== notice.userId || notice.kind !== 'TICKET_REPLY') return { skipped: 'invalid-sms-group' }
  const job = await db.backgroundJob.findUnique({ where: { dedupeKey: notice.smsJobKey! } })
  if (!job || job.kind !== 'notification.deliver') return { skipped: 'removed-sms-group' }
  if (job.status === 'QUEUED' && job.runAt > new Date()) return { deferUntil: job.runAt.toISOString(), reason: 'sms-collection-window' }
  if (job.status !== 'RUNNING') return { skipped: 'sms-group-not-claimed' }
  let payload: { notificationId?: unknown; channel?: unknown }
  try { payload = JSON.parse(job.payload) } catch { return { skipped: 'invalid-sms-group' } }
  if (payload.notificationId !== notice.id || payload.channel !== 'sms') return { skipped: 'sms-group-representative' }
  const members = await db.userNotification.findMany({ where: { smsJobKey: notice.smsJobKey, userId: notice.userId, kind: 'TICKET_REPLY' }, orderBy: { id: 'asc' }, take: 201 })
  if (!members.length || members.length > 200) return { skipped: 'invalid-sms-group-members' }
  const source = await (await import('@/modules/store/server/order-notifications')).ordinaryStoreReplySource(db, Number(match[2]), notice.userId, members.map(member => member.dedupeKey))
  if (!source) return { skipped: 'store-copy-source-changed' }
  const result = await (await import('@/modules/sms/server/sms')).notifyUserEventResult({ ...notice, titleFa: 'گفت‌وگوی سفارش به‌روز شد', bodyFa: 'پیام‌های تازهٔ گفت‌وگوی سفارش را در سایت ببینید.', href: `/dashboard/tickets/${source.ticketId}` }, { deliveryKey: notice.smsJobKey!, legacyAttempt: attempts > 1 })
  return result ? { sent: result.sent, delivery: result.status, logId: result.logId, grouped: true } : { sent: false, grouped: true }
}
