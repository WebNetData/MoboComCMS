import type { BackupHealth } from '@/modules/notifications/domain/backup-health'

/** The runner and the monitoring views share the same stale-lock threshold. */
export const expiredJobLockBefore = (now: Date) => new Date(now.getTime() - 10 * 60_000)

export type ProcessingHealth = {
  queue: { ready: number; scheduled: number; running: number; stalled: number; failed: number; oldestReadyAt: string | null } | null
  cache: 'shared' | 'fallback' | 'local' | 'unknown'
}
export type DashboardStorageReading = { state: 'available'; usedPercent: number } | { state: 'missing' | 'unavailable' }

export type DashboardOperationsHealth = ProcessingHealth & {
  observedAt: string
  database: 'ready' | 'unavailable' | 'unknown'
  backup: Pick<BackupHealth, 'status' | 'latestAt' | 'restoreTest'>
  storage: Record<'site' | 'downloads' | 'backups', DashboardStorageReading>
}

export type DashboardOperationsResponse = DashboardOperationsHealth & { memberId: number }
