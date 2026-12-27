import { db } from '@/platform/database/prisma'
import { logEvent } from '@/platform/observability/logger'
import { JOB_LABEL } from '@/modules/operations/domain/job-kinds'
import { expiredJobLockBefore } from '@/modules/operations/domain/queue-health'
import { getPublicExtensionRuntime } from '@/extensions/server/state'
import { enqueue } from './enqueue'
import { runtimeOwnsBackgroundWork } from './runtime'

/**
 * Background queue for heavy work. Requests enqueue and return at once; the
 * job scheduler (every minute, one instance at a time) runs due jobs within a
 * time budget, retries failures with backoff and keeps the result for the
 * monitoring page. Rows survive restarts, so nothing is lost on deploy.
 */

type Handler = (payload: Record<string, unknown>, job: {
  id: number; attempts: number; checkpoint: () => Promise<void>
  continueWith: (kind: string, payload: Record<string, unknown>, options?: { dedupeKey?: string }) => Promise<unknown>
}) => Promise<unknown>

const moduleUnavailable = Symbol('queue.moduleUnavailable')

/** Job kinds. Each handler loads its module lazily, so the queue has no import-time cost. */
const HANDLERS: Record<string, { run: Handler; modules?: readonly string[] }> = {
  'navigation.translate-draft': { run: async (payload, job) => (await import('@/modules/navigation/server/menu-translation')).runMenuTranslation(payload, job.checkpoint) },
  'hosting.operation': { run: async payload => (await import('@/modules/hosting/server/cloud-operations')).runCloudOperation(payload) },
  'identity.erase-files': { run: async payload => (await import('@/modules/identity/server/account-erasure')).runAccountErasureFiles(payload) },
  'pay.webhook-delivery': { run: async payload => (await import('@/modules/billing/server/pay')).deliverPayWebhook(payload) },
  'pay.bank-replacement': { run: async payload => (await import('@/modules/billing/server/pay')).executeBankReplacementSchedule(payload) },
  'pay.bot-delivery': { run: async payload => (await import('@/modules/billing/server/pay')).deliverBotPayment(payload) },
  'pay.transfer-match': { run: async payload => (await import('@/modules/billing/server/pay')).recoverTransferMatch(payload) },
  'sms.broadcast': { run: async (payload, job) => (await import('@/modules/sms/server/broadcast')).deliverBroadcast(payload, job.attempts) },
  'forms.stage-sms': { run: async (payload, job) => (await import('@/modules/forms/server/stage-sms')).deliverFormStageSms(payload, job) },
  'forms.webhook-delivery': { run: async payload => (await import('@/modules/forms/server/webhooks')).deliverFormWebhook(payload) },
  'crm.opportunity-reminder': { run: async payload => (await import('@/modules/livechat/server/crm-opportunity-reminders')).deliverOpportunityFollowUpReminder(payload) },
  'crm.quotation-reminder': { run: async payload => (await import('@/modules/livechat/server/crm-opportunities')).deliverQuotationReminder(payload) },
  'support.demand-fulfilled': { run: async (payload, job) => {
    const result = await (await import('@/modules/support/server/demand')).deliverDemandFulfilled(payload)
    if (!result.done) await job.continueWith('support.demand-fulfilled', { ...payload, cursor: result.cursor }, { dedupeKey: `demand:${payload.demandId}:${payload.version}:after:${result.cursor}` })
    return result
  } },
  'downloads.health': { run: async (payload, job) => (await import('@/modules/downloads/server/health')).runHealthBatch(job.checkpoint) },
  'store.file-integrity': { run: async (_payload, job) => (await import('@/modules/store/server/file-integrity')).checkStoreFileIntegrity(job.checkpoint) },
  'store.digital-gift': { run: async payload => {
    const id = Number(payload.giftId)
    if (!Number.isSafeInteger(id) || id < 1 || id > 2_147_483_647) throw new Error('Invalid digital gift ID')
    return (await import('@/modules/store/server/digital-gifts')).notifyDigitalGift(id)
  } },
  'ai.engineering': { run: async payload => (await import('@/modules/ai/server/engineering')).runEngineeringStep(payload) },
  'journal.editorial-decision': { modules: ['journal'], run: async payload => (await import('@/modules/journal/server/review-notifications')).deliverReviewDecision(payload) },
  'journal.comment-published': { modules: ['journal'], run: async payload => {
    const id = Number(payload.commentId)
    if (!Number.isSafeInteger(id) || id <= 0 || !['moderator', 'auto'].includes(String(payload.by))) throw new Error('Invalid comment notification intent')
    return (await import('@/modules/journal/server/comment-notifications')).notifyCommentPublished(id, payload.by as 'moderator' | 'auto')
  } },
  'cinema.person-publication': { modules: ['cinema', 'reviews'], run: async (payload, job) => {
    const result = await (await import('@/modules/cinema/server/people-notifications')).deliverPeoplePublication(payload, job.checkpoint)
    if (!result.done) await job.continueWith('cinema.person-publication', { ...payload, cursor: result.cursor }, { dedupeKey: `cinema-person:${payload.personId}:title:${payload.titleId}:after:${result.cursor}` })
    return result
  } },
  'cinema.people-names': { modules: ['cinema'], run: async (payload, job) => (await import('@/modules/cinema/server/metadata/people-names')).runPeopleNamesBackfill(payload, job) },
  'media.transfer': { run: async payload => (await import('@/modules/media/server/library')).runTransfer(payload) },
  'media.compatible-audio': { run: async (payload, job) => (await import('@/modules/media/server/library')).runCompatibleAudio(payload, job.id, job.attempts) },
  'media.subtitle-scan': { run: async (payload, job) => (await import('@/modules/media/server/found-subtitles/scan')).runSubtitleScan(payload, job) },
  'media.subtitle-backfill': { run: async (payload, job) => (await import('@/modules/media/server/found-subtitles/scan')).runSubtitleBackfill(payload, job) },
  'store.price-publication': { run: async payload => (await import('@/modules/catalog/server/price-schedules')).publishScheduledPrice(payload) },
  'store.price-drop': {
    run: async (payload, job) => {
      const { deliverProductPriceDrop } = await import('@/modules/catalog/server/price-drop-notifications')
      const result = await deliverProductPriceDrop(payload)
      if (!result.done) await job.continueWith('store.price-drop', { ...payload, cursor: result.cursor }, { dedupeKey: `product-price-drop:${payload.pointId}:after:${result.cursor}` })
      return result
    },
  },
  'store.price-history-baseline': {
    run: async (payload, job) => {
      const { baselineProductPrices } = await import('@/modules/catalog/server/price-history-baseline')
      const result = await baselineProductPrices(payload.cursor ?? 0)
      if (!result.done) await job.continueWith('store.price-history-baseline', { cursor: result.cursor }, { dedupeKey: `price-history-baseline:${result.cursor}` })
      return result
    },
  },
  'notification.deliver': {
    run: async (payload, job) => {
      const { deliverInboxCopy } = await import('@/modules/notifications/server/inbox')
      return deliverInboxCopy(Number(payload.notificationId), String(payload.channel || ''), { attempts: job.attempts })
    },
  },
  'notification.digest': {
    run: async (payload) => {
      const { deliverInboxDigest } = await import('@/modules/notifications/server/policy')
      return deliverInboxDigest(Number(payload.userId), String(payload.day || ''))
    },
  },
  // A count that failed right after a save (taxonomy/server/taxonomy.ts recountAfterWrite) is retried here with backoff.
  'taxonomy.recount': { run: async payload => {
    const { isTaxonomy } = await import('@/modules/taxonomy/domain/taxonomy')
    if (!isTaxonomy(payload.taxonomy)) throw new Error('Invalid taxonomy')
    await (await import('@/modules/taxonomy/server/taxonomy')).recount(payload.taxonomy)
    return { taxonomy: payload.taxonomy }
  } },
  'forum.reputation-recount': {
    run: async (payload, job) => {
      const { recountReputation } = await import('@/modules/forum/server/community')
      let cursor = Number(payload.cursor) || 0, changed = 0
      const deadline = Date.now() + 35_000
      while (Date.now() < deadline) {
        await job.checkpoint()
        const page = await recountReputation(cursor)
        changed += page.changed
        if (page.next === null) return { changed, done: true }
        cursor = page.next
      }
      await job.continueWith('forum.reputation-recount', { cursor }, { dedupeKey: `forum-reputation:after:${cursor}:${Date.now()}` })
      return { changed, done: false, continuedFrom: cursor }
    },
  },
  'images.optimize': {
    run: async (payload, job) => {
      const { optimizeImages } = await import('@/modules/site/server/images')
      let cursor = payload.cursor ?? 0
      let changed = 0, saved = 0
      const deadline = Date.now() + 40_000
      while (Date.now() < deadline) {
        await job.checkpoint()
        const page = await optimizeImages({ cursor, limit: 20 })
        changed += page.changed; saved += page.saved
        if (page.next === null) return { changed, saved, done: true }
        cursor = page.next
      }
      // Out of time: continue in a follow-up job from where this one stopped.
      await job.continueWith('images.optimize', { cursor })
      return { changed, saved, done: false, continuedFrom: cursor }
    },
  },
  'images.clear-cache': { run: async () => (await import('@/modules/site/server/images')).clearImageCache() },
  'search.reindex': { run: async () => (await import('@/modules/content/server/jobs')).runEngagementJobs({ full: true }) },
  'cdn.purge': { run: async () => (await import('@/modules/server-panel/server/domains')).purgeCloudflareCache() },
  // Bulk import: one time-boxed slice per queue job; the import's own history is in ImportJob/ImportRecord.
  'imports.run': {
    run: async (payload, job) => {
      const jobId = Number(payload.jobId)
      if (!Number.isSafeInteger(jobId) || jobId <= 0) return { skipped: true }
      const { runSlice } = await import('@/modules/imports/server/execution')
      const result = await runSlice(jobId, 35_000)
      if (result.next) await job.continueWith('imports.run', { jobId })
      return { jobId, ...result }
    },
  },
  'imports.rollback': {
    run: async (payload, job) => {
      const jobId = Number(payload.jobId)
      if (!Number.isSafeInteger(jobId) || jobId <= 0) return { skipped: true }
      const { rollbackSlice } = await import('@/modules/imports/server/execution')
      const result = await rollbackSlice(jobId, 35_000)
      if (result.next) await job.continueWith('imports.rollback', { jobId })
      return { jobId, ...result }
    },
  },
}

export { JOB_LABEL } from '@/modules/operations/domain/job-kinds'
export { enqueue, isJobKind } from './enqueue'


const backoff = (attempts: number) => Math.min(60, 2 ** attempts) * 60_000
const MAX_ATTEMPTS = 5

/** Runs due jobs one after another for up to `budgetMs`. Called by the job scheduler. */
export async function runQueue(budgetMs = 45_000, kinds?: string[]) {
  if (!(kinds?.length === 1 && kinds[0] === 'ai.engineering') && !runtimeOwnsBackgroundWork()) return { ran: 0 }
  const until = Date.now() + budgetMs
  let ran = 0
  const pausedKinds = new Set<string>()
  // Jobs stuck in RUNNING (a crashed instance) go back to the queue after 10 minutes;
  // a job that was interrupted on every attempt stops instead of taking the instance down again.
  const stuck = { status: 'RUNNING', lockedAt: { lt: expiredJobLockBefore(new Date()) }, ...(kinds ? { kind: { in: kinds } } : {}) }
  await db.backgroundJob.updateMany({ where: { ...stuck, attempts: { gte: MAX_ATTEMPTS } }, data: { status: 'FAILED', lockedAt: null, finishedAt: new Date(), lastError: 'interrupted on every attempt' } })
  await db.backgroundJob.updateMany({ where: stuck, data: { status: 'QUEUED', lockedAt: null } })
  while (Date.now() < until) {
    const job = await db.backgroundJob.findFirst({ where: {
      status: 'QUEUED', runAt: { lte: new Date() }, kind: { in: kinds, notIn: [...pausedKinds] },
    }, orderBy: { id: 'asc' } })
    if (!job) break
    const lockedAt = new Date()
    const claimed = await db.backgroundJob.updateMany({ where: { id: job.id, status: 'QUEUED', attempts: job.attempts }, data: { status: 'RUNNING', lockedAt, attempts: { increment: 1 } } })
    if (!claimed.count) continue
    ran++
    const lease = { id: job.id, status: 'RUNNING', lockedAt, attempts: job.attempts + 1 }
    const handler = HANDLERS[job.kind]
    if (!handler) {
      // A kind this version does not know (an older or newer release queued it) is kept as failed, never reported as done.
      const failed = await db.backgroundJob.updateMany({ where: lease, data: { status: 'FAILED', lastError: `unknown job kind: ${job.kind}`.slice(0, 1000), lockedAt: null, finishedAt: new Date() } })
      if (failed.count) logEvent('error', 'queue.job_failed', { jobId: job.id, kind: job.kind, attempts: job.attempts + 1, error: 'unknown job kind' })
      continue
    }
    let authorityDenied = false
    try {
      let payload: Record<string, unknown> = {}
      try { payload = JSON.parse(job.payload || '{}') } catch { /* empty payload */ }
      // A damaged captured envelope must not silently turn a human continuation into system work.
      const manual = job.kind === 'navigation.translate-draft' || !!job.dedupeKey?.startsWith('manual:') || job.payload.includes('"__mobocomManualAuthority"') || (payload != null && Object.prototype.hasOwnProperty.call(payload, '__mobocomManualAuthority'))
      const checkpoint = async () => {
        if (manual) {
          const current = await db.backgroundJob.findUnique({ where: { id: job.id } })
          if (!current || current.status !== lease.status || current.attempts !== lease.attempts || current.lockedAt?.getTime() !== lease.lockedAt.getTime()) throw new Error('Queue lease changed')
          if (!await (await import('@/modules/operations/server/queue-authority')).authorizedManualJob(payload)) {
            authorityDenied = true
            throw new Error('اختیار اپراتور معتبر نیست یا بررسی آن در دسترس نیست؛ با حساب مجاز دوباره تلاش کنید.')
          }
        }
        if (handler.modules) {
          const extensionState = await getPublicExtensionRuntime({ setting: db.setting })
          if (handler.modules.some(module => !extensionState[module]?.enabled)) throw moduleUnavailable
        }
      }
      const continueWith = async (kind: string, next: Record<string, unknown>, options: { dedupeKey?: string } = {}) => {
        if (!manual) return enqueue(kind, next, options)
        const authority = await import('@/modules/operations/server/queue-authority')
        return db.$transaction(async tx => {
          const owned = await tx.backgroundJob.updateMany({ where: lease, data: { lockedAt: lease.lockedAt } })
          if (!owned.count) throw new Error('Queue lease changed')
          if (!await authority.authorizedManualJob(payload, tx)) {
            authorityDenied = true
            throw new Error('اختیار اپراتور معتبر نیست یا بررسی آن در دسترس نیست؛ با حساب مجاز دوباره تلاش کنید.')
          }
          return enqueue(kind, authority.manualContinuation(payload, next), options, tx)
        })
      }
      await checkpoint()
      const result = await handler.run(payload, { id: job.id, attempts: job.attempts + 1, checkpoint, continueWith })
      // Delivery policy may defer an existing copy without recording a provider failure.
      // Keep the exact claimed row/attempt history; no transport runs while it is deferred.
      if (job.kind === 'notification.deliver' && result && typeof result === 'object' && 'deferUntil' in result) {
        const runAt = new Date(String(result.deferUntil))
        if (!Number.isFinite(runAt.getTime()) || runAt.getTime() <= Date.now() || runAt.getTime() > Date.now() + 2 * 86400000) throw new Error('Invalid notification deferral')
        await db.backgroundJob.updateMany({ where: lease, data: { status: 'QUEUED', runAt, attempts: job.attempts, lockedAt: null, lastError: '', result: JSON.stringify(result).slice(0, 4000) } })
        continue
      }
      await db.backgroundJob.updateMany({ where: lease, data: { status: 'DONE', finishedAt: new Date(), lockedAt: null, lastError: '', result: JSON.stringify(result ?? null, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)).slice(0, 4000) } })
    } catch (error) {
      if (error === moduleUnavailable) {
        // Keep the claimed row, schedule and retry history for the next scheduler pass.
        await db.backgroundJob.updateMany({ where: lease, data: { status: 'QUEUED', lockedAt: null, attempts: job.attempts } })
        pausedKinds.add(job.kind)
        ran--
        continue
      }
      const message = error instanceof Error ? error.message : String(error)
      const attempts = job.attempts + 1
      const failed = await db.backgroundJob.updateMany({ where: lease, data: authorityDenied || attempts >= MAX_ATTEMPTS ? { status: 'FAILED', lastError: message.slice(0, 1000), lockedAt: null, finishedAt: new Date() } : { status: 'QUEUED', lastError: message.slice(0, 1000), lockedAt: null, runAt: new Date(Date.now() + backoff(attempts)) } })
      if (failed.count) logEvent('error', 'queue.job_failed', { jobId: job.id, kind: job.kind, attempts, error: message })
    }
  }
  return { ran }
}

/** One bounded maintenance pass, shared by built-in and external schedulers. */
export async function pruneFinishedJobs() {
  const { acquireLease } = await import('@/modules/settings/server')
  if (!await acquireLease('jobs.queue-retention', 5 * 60_000)) return 0
  const expired = { status: { in: ['DONE', 'FAILED'] }, finishedAt: { lt: new Date(Date.now() - 7 * 86_400_000) } }
  const rows = await db.backgroundJob.findMany({
    where: expired, select: { id: true }, orderBy: [{ finishedAt: 'asc' }, { id: 'asc' }], take: 500,
  })
  if (!rows.length) return 0
  // A manual retry can return a failed job to the queue after the read.
  return (await db.backgroundJob.deleteMany({ where: { ...expired, id: { in: rows.map(row => row.id) } } })).count
}

export async function runScheduledQueue(budgetMs?: number) {
  if (!runtimeOwnsBackgroundWork()) return { ran: 0 }
  try {
    await pruneFinishedJobs()
  } catch (error) {
    logEvent('error', 'queue.retention_failed', { errorName: error instanceof Error ? error.name : 'unknown' })
  }
  try {
    const { runManagementReviews } = await import('@/modules/ai/server/management-review')
    await runManagementReviews()
  } catch (error) {
    logEvent('error', 'ai.management_schedule_failed', { error })
  }
  try {
    const { reconcileFormWebhookDeliveries } = await import('@/modules/forms/server/webhooks')
    await reconcileFormWebhookDeliveries()
  } catch (error) {
    logEvent('error', 'forms.webhook_reconcile_failed', { error })
  }
  try {
    const { scheduleStoreFileIntegrity } = await import('@/modules/store/server/file-integrity')
    await scheduleStoreFileIntegrity()
  } catch (error) {
    logEvent('error', 'store.file_integrity_schedule_failed', { errorName: error instanceof Error ? error.name : 'unknown' })
  }
  return runQueue(budgetMs)
}

export async function queueOverview() {
  const [counts, recent] = await Promise.all([
    db.backgroundJob.groupBy({ by: ['status'], _count: { _all: true } }),
    db.backgroundJob.findMany({ orderBy: { id: 'desc' }, take: 20 }),
  ])
  return {
    counts: Object.fromEntries(counts.map((row) => [row.status, row._count._all])),
    recent: recent.map((row) => ({ id: row.id, kind: row.kind, label: JOB_LABEL[row.kind] || row.kind, status: row.status, attempts: row.attempts, lastError: row.lastError, result: row.kind === 'navigation.translate-draft' ? '' : row.result, createdAt: row.createdAt.toISOString(), finishedAt: row.finishedAt?.toISOString() || null })),
  }
}

export async function retryJob(id: number) {
  const updated = await db.backgroundJob.updateMany({ where: { id, status: 'FAILED' }, data: { status: 'QUEUED', runAt: new Date(), attempts: 0, lastError: '' } })
  return updated.count > 0
}
