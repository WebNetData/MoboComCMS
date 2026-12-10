import { logEvent } from '@/platform/observability/logger'
import { acquireLease } from '@/modules/settings/server'

export const storeNoticeJob = {
  name: 'store-operations-notices',
  everyMs: 300_000,
  run: async () => (await import('@/modules/fulfillment/server/store-notices')).runStoreNotices(),
}

export const supportNoticeJob = {
  name: 'support-response-notices',
  everyMs: 300_000,
  run: async () => (await import('@/modules/support/server/response-notices')).runSupportResponseNotices(),
}

/** Cron and the built-in scheduler contend for the same database lease. */
export async function runExternalNotice<T>(job: { name: string; everyMs: number; run: () => Promise<T> }) {
  try {
    if (!await acquireLease(`jobs.${job.name}`, job.everyMs - 5_000)) return { status: 'leased' as const }
    return { status: 'completed' as const, result: await job.run() }
  } catch (error) {
    logEvent('error', 'jobs.failed', { job: job.name, errorName: error instanceof Error ? error.name : 'unknown' })
    return { status: 'failed' as const }
  }
}
