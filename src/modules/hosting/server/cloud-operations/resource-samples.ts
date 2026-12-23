import type { Prisma } from '@prisma/client'
import { isModuleEnabled } from '@/extensions/server/modules'
import { cleanResourceMetrics, positiveInteger, resourceSampleIntervalMs, type ProxmoxNetworkSample, type ResourceHistory, type ResourceMetrics } from '@/modules/hosting/domain/resource-usage'
import { db } from '@/platform/database/prisma'

const retentionMs = 7 * 24 * 60 * 60_000
type Scope = { scope: string; trafficPeriod: ResourceHistory['trafficPeriod'] }
type SampleClient = Pick<Prisma.TransactionClient, 'hostingResourceSample'>
type NetworkMetadata = Pick<ProxmoxNetworkSample, 'uptimeSeconds' | 'portMbps'>

function scheduledProxmoxSample(row: { observedAt: Date; metrics: string }): ProxmoxNetworkSample | null {
  try {
    const stored = JSON.parse(row.metrics)
    const metadata = stored?.proxmoxNetwork
    if (!positiveInteger(metadata?.uptimeSeconds)) return null
    return {
      observedAt: row.observedAt, metrics: cleanResourceMetrics(stored),
      uptimeSeconds: metadata.uptimeSeconds, portMbps: positiveInteger(metadata.portMbps) ? metadata.portMbps : null,
    }
  } catch { return null }
}

export async function priorProxmoxSample(serviceId: number, scope: string, observedAt: Date, client: SampleClient): Promise<ProxmoxNetworkSample | null> {
  const bucketAt = Math.floor(+observedAt / resourceSampleIntervalMs) * resourceSampleIntervalMs
  const row = await client.hostingResourceSample.findFirst({
    where: { serviceId, scope, bucketAt: { gte: new Date(bucketAt - 2 * resourceSampleIntervalMs), lt: new Date(bucketAt) } },
    select: { observedAt: true, metrics: true }, orderBy: { bucketAt: 'desc' },
  })
  return row ? scheduledProxmoxSample(row) : null
}

export async function resourceHistory(serviceId: number, { scope, trafficPeriod }: Scope, now = new Date()): Promise<ResourceHistory> {
  const rows = await db.hostingResourceSample.findMany({
    where: { serviceId, scope, observedAt: { gte: new Date(+now - retentionMs) } },
    select: { observedAt: true, metrics: true }, orderBy: { bucketAt: 'desc' }, take: 48,
  })
  return {
    trafficPeriod,
    samples: rows.reverse().flatMap(row => {
      try { return [{ observedAt: row.observedAt.toISOString(), metrics: cleanResourceMetrics(JSON.parse(row.metrics)) }] }
      catch { return [] }
    }),
  }
}

export async function storeResourceSample(
  serviceId: number, scope: string, observedAt: Date, metrics: ResourceMetrics,
  client?: SampleClient, proxmoxNetwork?: NetworkMetadata,
) {
  if (!Object.keys(metrics).length) return 0
  const bucketAt = new Date(Math.floor(+observedAt / resourceSampleIntervalMs) * resourceSampleIntervalMs)
  const data = { serviceId, scope, bucketAt, observedAt, metrics: JSON.stringify({ ...metrics, proxmoxNetwork }) }
  if (client) {
    const where = { serviceId_scope_bucketAt: { serviceId, scope, bucketAt } }
    const existing = await client.hostingResourceSample.findUnique({
      where, select: { observedAt: true, metrics: true },
    })
    if (existing) {
      if (!proxmoxNetwork || scheduledProxmoxSample(existing)) return 0
      // The scheduled reading supplies the uptime and counters needed for the next interval.
      await client.hostingResourceSample.update({ where, data: { observedAt, metrics: data.metrics } })
      return 1
    }
    // The caller retries the entire serializable transaction if a manual observation wins the sample slot.
    await client.hostingResourceSample.create({ data })
    return 1
  }
  try {
    await db.hostingResourceSample.create({ data })
    return 1
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') return 0
    throw error
  }
}

export async function pruneHostingResourceSamples(now = new Date()) {
  if (!await isModuleEnabled('hosting')) return { removed: 0 }
  const result = await db.hostingResourceSample.deleteMany({ where: { observedAt: { lt: new Date(+now - retentionMs) } } })
  return { removed: result.count }
}
