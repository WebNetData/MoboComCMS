import { httpTimingSnapshot } from '@/platform/observability/http-timing'
import { coreVersion } from '@/platform/extensions/version'
import os from 'node:os'
import fs from 'node:fs/promises'
import { db } from '@/platform/database/prisma'
import { cacheStats, kv, kvHealth } from '@/platform/cache/kv'
import { metricsSnapshot } from '@/platform/observability/metrics'
import { queueOverview } from '@/modules/operations/server/queue'
import { readBackupStatus } from './dashboard-health'
import { healthActions } from '@/modules/operations/domain/health'
import { expiredJobLockBefore } from '@/modules/operations/domain/queue-health'
import { sectionThemeHealth } from '@/modules/packages/server/section-themes'
import { browserAppearanceEvents, themeRuntimeEvents } from '@/modules/packages/server/theme-runtime'
import { savedUpdateHealth } from '@/modules/updater/server/service'
import { savedRepositoryLicenseHealth } from '@/modules/repository/server/client/license-health'
import { storageCapacity } from './storage-capacity'
import { boundedHealthCheck } from './bounded-health-check'
import { loadRouteAliases, routableSections } from '@/modules/site/server/routes'
import { percentile, vitalKinds } from '@/modules/operations/domain/web-vitals'
import { vitalsByPublication } from './vitals-by-publication'

export { percentile } from '@/modules/operations/domain/web-vitals'

/**
 * The monitoring page: server health (CPU, memory, disk), database and cache
 * latency, queues and scheduler, recent errors and slow queries, and real-user
 * speed (Web Vitals, p75 over 24 hours) — what to look at when the site grows.
 */

/** Google's "good" / "poor" limits for each vital (ms, CLS unitless). */
export const VITAL_LIMITS: Record<string, [number, number]> = { LCP: [2500, 4000], INP: [200, 500], CLS: [0.1, 0.25], FCP: [1800, 3000], TTFB: [800, 1800] }

export const rateVital = (kind: string, value: number): 'good' | 'needs' | 'poor' => {
  const [good, poor] = VITAL_LIMITS[kind] || [Infinity, Infinity]
  return value <= good ? 'good' : value <= poor ? 'needs' : 'poor'
}

/** One sampled measurement from a visitor's browser. Bad input is ignored. */
function sample(input: unknown, device: string) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const { name, value: rawValue, page: rawPage } = input as Record<string, unknown>
  if (typeof name !== 'string' || (typeof rawValue !== 'number' && typeof rawValue !== 'string')) return
  const kind = name
  const value = Number(rawValue)
  if (!vitalKinds.includes(kind as (typeof vitalKinds)[number]) || !Number.isFinite(value) || value < 0 || value > (kind === 'CLS' ? 10 : 120_000)) return
  const page = (typeof rawPage === 'string' && rawPage || '/').split(/[?#]/)[0].replace(/\/\d+(?=\/|$)/g, '/:id').slice(0, 120)
  if (page.includes('\0')) return
  return { kind, value, page, device }
}

export async function recordVitals(inputs: unknown[], userAgent: string) {
  const device = /Mobi|Android|iPhone/i.test(userAgent) ? 'mobile' : 'desktop'
  const data = inputs.slice(0, 10).map(input => sample(input, device)).filter(row => row !== undefined)
  if (data.length) await db.perfSample.createMany({ data }).catch(() => undefined)
}

export async function recordVital(input: Record<string, unknown>, userAgent: string) {
  await recordVitals([input], userAgent)
}

export async function prunePerfSamples() {
  await db.perfSample.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 7 * 86_400_000) } } })
}

// Share the aggregate only. Authorization, operational health and job status stay live.
let report: { until: number; pending: Promise<Awaited<ReturnType<typeof collectVitals>>> } | undefined
function vitals() {
  if (report && report.until > Date.now()) return report.pending
  const pending = collectVitals().catch(error => {
    if (report?.pending === pending) report = undefined
    throw error
  })
  report = { pending, until: Date.now() + 30_000 }
  return pending
}

async function collectVitals() {
  const limit = 50_000
  const [collected, aliases] = await Promise.all([
    db.perfSample.findMany({ where: { createdAt: { gte: new Date(Date.now() - 86_400_000) } },
      select: { kind: true, value: true, page: true, device: true }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit + 1 }),
    loadRouteAliases(),
  ])
  const capped = collected.length > limit
  const rows = capped ? collected.slice(0, limit) : collected
  const groups = new Map<string, { all: number[]; mobile: number[]; desktop: number[] }>()
  for (const kind of vitalKinds) groups.set(kind, { all: [], mobile: [], desktop: [] })
  const pages = new Map<string, number[]>()
  for (const row of rows) {
    const group = groups.get(row.kind)
    if (group) {
      group.all.push(row.value)
      if (row.device === 'desktop' || row.device === 'mobile') group[row.device].push(row.value)
    }
    if (row.kind !== 'LCP') continue
    const values = pages.get(row.page)
    if (values) values.push(row.value)
    else pages.set(row.page, [row.value])
  }
  return {
    samples: rows.length,
    capped,
    publication: vitalsByPublication(rows, routableSections(), aliases),
    metrics: vitalKinds.map((kind) => {
      const { all, mobile, desktop } = groups.get(kind)!
      const p75 = percentile(all, 75)
      return { kind, p75, rating: rateVital(kind, p75), count: all.length, mobile: percentile(mobile, 75), desktop: percentile(desktop, 75) }
    }),
    slowPages: [...pages].filter(([, values]) => values.length >= 3).map(([page, values]) => ({ page, lcp: percentile(values, 75), count: values.length })).sort((a, b) => b.lcp - a.lcp).slice(0, 10),
  }
}

async function disk() {
  try {
    const stat = await fs.statfs(process.cwd())
    const total = stat.blocks * stat.bsize, free = stat.bavail * stat.bsize
    return { total, free, usedPercent: total ? Math.round(((total - free) / total) * 100) : 0 }
  } catch { return null }
}

const applicationCapacity = boundedHealthCheck(disk, () => null)

async function database() {
  const started = performance.now()
  const ok = await db.$queryRawUnsafe('SELECT 1').then(() => true).catch(() => false)
  return { ok, pingMs: Math.round((performance.now() - started) * 10) / 10, engine: (process.env.DATABASE_URL || '').startsWith('file:') ? 'SQLite' : 'PostgreSQL' }
}

export async function monitoringOverview() {
  const store = await kv()
  const [db_, diskInfo, cachePing, queue, fulfillment, leases, perf, backup, appearance, stalledJobs, softwareUpdate, repositoryLicenses, storage] = await Promise.all([
    database(), applicationCapacity(), store.ping(), queueOverview(),
    db.fulfillmentJob.groupBy({ by: ['status'], _count: { _all: true } }).catch(() => []),
    db.setting.findMany({ where: { key: { startsWith: 'lease.' } } }).catch(() => []),
    vitals(),
    readBackupStatus(),
    db.$transaction(sectionThemeHealth, { isolationLevel: 'Serializable', maxWait: 2000, timeout: 6000 }).catch(() => null),
    db.backgroundJob.count({ where: { status: 'RUNNING', lockedAt: { lt: expiredJobLockBefore(new Date()) } } }),
    savedUpdateHealth().catch(() => null),
    db.$transaction(savedRepositoryLicenseHealth, { isolationLevel: 'Serializable', maxWait: 2000, timeout: 6000 }).catch(() => null),
    storageCapacity(),
  ])
  // A configured Redis that does not answer: since when, how many tries, the last error (kv.ts reconnects by itself).
  const { degraded, degradedSince, attempts: reconnectAttempts, lastError } = await kvHealth()
  const redisFallback = { degraded, degradedSince, reconnectAttempts, lastError }
  const memory = process.memoryUsage()
  const total = cacheStats.hits + cacheStats.misses
  const runtime = metricsSnapshot()
  return {
    now: new Date().toISOString(),
    backup,
    appearance,
    appearanceRuntime: themeRuntimeEvents(runtime.errors),
    appearanceBrowser: browserAppearanceEvents(runtime.errors),
    softwareUpdate,
    repositoryLicenses,
    health: healthActions({ database: db_.ok, cacheDegraded: degraded, failedJobs: queue.counts.FAILED || 0, stalledJobs, backup }),
    system: {
      node: process.version, platform: `${os.type()} ${os.release()}`, cpus: os.cpus().length, load: os.loadavg().map((n) => Math.round(n * 100) / 100),
      memory: { total: os.totalmem(), free: os.freemem(), rss: memory.rss, heapUsed: memory.heapUsed, heapTotal: memory.heapTotal },
      uptime: Math.round(process.uptime()), disk: diskInfo, storage, instance: `${os.hostname()}:${process.pid}`,
    },
    database: db_,
    cache: { backend: store.kind, pingMs: cachePing, configured: !!process.env.REDIS_URL, ...redisFallback, hits: cacheStats.hits, misses: cacheStats.misses, errors: cacheStats.errors, hitRate: total ? Math.round((cacheStats.hits / total) * 100) : 0 },
    queue,
    fulfillment: Object.fromEntries(fulfillment.map((row) => [row.status, row._count._all])),
    scheduler: leases.map((row) => ({ name: row.key.slice(6), until: row.value })).sort((a, b) => a.name.localeCompare(b.name)),
    runtime,
    http: { version: coreVersion, groups: httpTimingSnapshot() },
    vitals: perf,
    cdn: { assetPrefix: process.env.CDN_URL || '', mediaCdn: process.env.NEXT_PUBLIC_MEDIA_CDN || '' },
  }
}

/** Clears the CDN (Cloudflare) cache of the site's zones. */
export async function purgeCdn() {
  const { purgeCloudflareCache } = await import('@/modules/server-panel/server/domains')
  return purgeCloudflareCache()
}
