export type NotificationCopyStatus = 'QUEUED' | 'SENDING' | 'ACCEPTED' | 'FAILED' | 'SKIPPED' | 'UNKNOWN'

/** A completed queue job is not proof of provider acceptance or handset delivery. */
export function notificationCopyStatus(job?: { status: string; result: string } | null): NotificationCopyStatus {
  if (!job) return 'UNKNOWN'
  if (job.status === 'QUEUED') return 'QUEUED'
  if (job.status === 'RUNNING') return 'SENDING'
  if (job.status === 'FAILED') return 'FAILED'
  if (job.status !== 'DONE') return 'UNKNOWN'
  let result: { skipped?: unknown; sent?: unknown; delivery?: unknown }
  try { result = JSON.parse(job.result) } catch { return 'UNKNOWN' }
  if (!result || typeof result !== 'object') return 'UNKNOWN'
  if (result.skipped || result.delivery === 'SKIPPED') return 'SKIPPED'
  if (result.delivery === 'FAILED') return 'FAILED'
  if (result.sent === true && result.delivery === 'SENT') return 'ACCEPTED'
  return 'UNKNOWN'
}
