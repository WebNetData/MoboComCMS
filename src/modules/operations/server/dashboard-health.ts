import { kvHealth } from '@/platform/cache/kv'
import { db } from '@/platform/database/prisma'
import { databaseReady } from '@/platform/health/readiness'
import { expiredJobLockBefore, type DashboardOperationsHealth, type DashboardStorageReading, type ProcessingHealth } from '@/modules/operations/domain/queue-health'
import { backupHealth, unavailableBackupHealth } from '@/modules/notifications/server/backup-status'
import { operationsAttention } from '@/modules/operations/domain/health'
import { boundedHealthCheck } from './bounded-health-check'
import { storageCapacity, type StorageCapacity } from './storage-capacity'

async function readQueue(now: Date): Promise<NonNullable<ProcessingHealth['queue']>> {
  const due = { status: 'QUEUED', runAt: { lte: now } }
  return db.$transaction(async tx => {
    const [ready, scheduled, running, stalled, failed, oldest] = await Promise.all([
      tx.backgroundJob.count({ where: due }),
      tx.backgroundJob.count({ where: { status: 'QUEUED', runAt: { gt: now } } }),
      tx.backgroundJob.count({ where: { status: 'RUNNING' } }),
      tx.backgroundJob.count({ where: { status: 'RUNNING', lockedAt: { lt: expiredJobLockBefore(now) } } }),
      tx.backgroundJob.count({ where: { status: 'FAILED' } }),
      tx.backgroundJob.findFirst({ where: due, orderBy: { runAt: 'asc' }, select: { runAt: true } }),
    ])
    return { ready, scheduled, running, stalled, failed, oldestReadyAt: oldest?.runAt.toISOString() ?? null }
  }, { isolationLevel: 'Serializable', maxWait: 1000, timeout: 1400 })
}

const queueHealth = boundedHealthCheck<ProcessingHealth['queue']>(() => readQueue(new Date()), () => null)
const sharedCacheHealth = boundedHealthCheck<ProcessingHealth['cache']>(async () => {
  const { backend, configured, degraded } = await kvHealth()
  if (degraded) return 'fallback'
  if (backend === 'redis') return 'shared'
  return configured ? 'unknown' : 'local'
}, () => 'unknown')
export const readBackupStatus = boundedHealthCheck(backupHealth, unavailableBackupHealth)
const databaseHealth = boundedHealthCheck<DashboardOperationsHealth['database']>(
  async () => await databaseReady() ? 'ready' : 'unavailable', () => 'unknown',
)

async function processingHealth(): Promise<ProcessingHealth> {
  const [queue, cache] = await Promise.all([queueHealth(), sharedCacheHealth()])
  return { queue, cache }
}

function storageReading(reading: StorageCapacity[keyof StorageCapacity]): DashboardStorageReading {
  return reading.state === 'available' ? { state: 'available', usedPercent: reading.usedPercent } : { state: reading.state }
}

export async function dashboardOperationsHealth(): Promise<DashboardOperationsHealth> {
  const observedAt = new Date().toISOString()
  const [processing, database, backup, storage] = await Promise.all([
    processingHealth(), databaseHealth(), readBackupStatus(), storageCapacity(),
  ])
  return {
    ...processing, observedAt, database,
    backup: { status: backup.status, latestAt: backup.latestAt, restoreTest: backup.restoreTest },
    storage: { site: storageReading(storage.site), downloads: storageReading(storage.downloads), backups: storageReading(storage.backups) },
  }
}

export async function dashboardOperationsAttention() {
  const [{ queue, cache }, backup] = await Promise.all([processingHealth(), readBackupStatus()])
  return {
    actions: operationsAttention({
      cacheDegraded: cache === 'fallback',
      failedJobs: queue?.failed ?? 0,
      stalledJobs: queue?.stalled ?? 0,
      backup,
    }),
    incomplete: !queue || cache === 'unknown' || backup.status === 'unavailable',
  }
}
