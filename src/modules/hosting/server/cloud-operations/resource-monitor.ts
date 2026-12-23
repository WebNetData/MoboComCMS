import { isModuleEnabled } from '@/extensions/server/modules'
import {
  positiveInteger, proxmoxNetworkInterval, reachedQuota, reachedTrafficAlert, resourceNoticeThreshold, resourceSampleIntervalMs,
  type ResourceMonitoringSettings,
} from '@/modules/hosting/domain/resource-usage'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { db } from '@/platform/database/prisma'
import { logEvent } from '@/platform/observability/logger'
import { transaction } from './common'
import { memberObservationOperation, observeResource } from './observe'
import { priorProxmoxSample, storeResourceSample } from './resource-samples'

type Observation = NonNullable<Awaited<ReturnType<typeof memberObservationOperation>>>
type DueMonitor = {
  id: string; scope: string; serviceId: number; nextSampleAt: Date
  trafficAlertPercent: number | null; trafficAlertRevision: number
  service: { userId: number }
}
const maxPerRun = 8
const parallelReads = 2
const alertColumns = { lastHighCpuAt: true, lastHighMemoryAt: true, lastHighDiskAt: true, lastHighTrafficAt: true } as const
const clearedAlerts = { lastHighCpuAt: null, lastHighMemoryAt: null, lastHighDiskAt: null, lastHighTrafficAt: null }
const resources = [
  { field: 'lastHighCpuAt', key: 'cpu', fa: 'پردازنده', en: 'CPU' },
  { field: 'lastHighMemoryAt', key: 'memory', fa: 'حافظه', en: 'memory' },
  { field: 'lastHighDiskAt', key: 'disk', fa: 'فضای دیسک اصلی', en: 'root disk space' },
] as const

export async function resourceMonitoringSettings(serviceId: number, observation: Observation): Promise<ResourceMonitoringSettings | null> {
  if (!observation.trafficPeriod) return null
  const row = await db.hostingResourceMonitor.findUnique({ where: { serviceId }, select: { scope: true, trafficAlertPercent: true } })
  const enabled = row?.scope === observation.scope
  return {
    enabled, cpuAlerts: observation.trafficPeriod === 'uptime' || observation.trafficPeriod === 'billing',
    ...(observation.trafficPeriod === 'billing' ? { cpuOnlyAlerts: true } : {}),
    ...(observation.trafficPeriod !== 'uptime' || observation.portMbps !== null
      ? { trafficAlertPercent: enabled ? row?.trafficAlertPercent ?? null : null } : {}),
    ...(observation.portMbps === null ? {} : { trafficAlertPortMbps: observation.portMbps }),
    ...(observation.trafficPeriod === 'calendar' ? { accountQuotaAlerts: true } : {}),
  }
}

export async function setResourceMonitoring(userId: number, serviceId: number, enabled: boolean, trafficAlertPercent?: number | null): Promise<boolean | null> {
  return transaction(async tx => {
    if (!await isModuleEnabled('hosting', tx)) return null
    if (!enabled) {
      const service = await tx.hostingService.findFirst({ where: { id: serviceId, userId }, select: { id: true } })
      if (!service) return null
      await tx.hostingResourceMonitor.deleteMany({ where: { serviceId } })
      return false
    }
    const observation = await memberObservationOperation(userId, serviceId, tx)
    if (!observation?.trafficPeriod) return null
    if (typeof trafficAlertPercent === 'number' && observation.trafficPeriod === 'uptime' && observation.portMbps === null) return null
    const where = { serviceId }
    const current = await tx.hostingResourceMonitor.findUnique({ where })
    if (current?.scope === observation.scope) {
      if (trafficAlertPercent !== undefined && trafficAlertPercent !== current.trafficAlertPercent) {
        await tx.hostingResourceMonitor.update({
          where: { id: current.id }, data: { trafficAlertPercent, lastHighTrafficAt: null, trafficAlertRevision: { increment: 1 } },
        })
      }
      return true
    }
    if (current) await tx.hostingResourceMonitor.delete({ where: { id: current.id } })
    await tx.hostingResourceMonitor.create({ data: { serviceId, scope: observation.scope, nextSampleAt: new Date(), trafficAlertPercent } })
    return true
  })
}

function consecutive(current: Date, prior: Date | null) {
  if (!prior) return false
  const elapsed = +current - +prior
  return elapsed >= resourceSampleIntervalMs - 60_000 && elapsed <= 3 * resourceSampleIntervalMs
}

async function sampleDueService(monitor: DueMonitor, now: Date) {
  const { id, serviceId, scope, trafficAlertPercent, trafficAlertRevision, service: { userId } } = monitor
  const nextSampleAt = new Date(+now + resourceSampleIntervalMs)
  const claimed = await db.hostingResourceMonitor.updateMany({
    where: { id, nextSampleAt: monitor.nextSampleAt, trafficAlertRevision }, data: { nextSampleAt },
  })
  if (!claimed.count) return 'skipped'

  const unavailable = async () => {
    await db.hostingResourceMonitor.updateMany({ where: { id, nextSampleAt, trafficAlertRevision }, data: clearedAlerts })
    return 'unavailable' as const
  }
  const observation = await memberObservationOperation(userId, serviceId)
  if (!observation) return unavailable()
  if (!observation.trafficPeriod || observation.scope !== scope) {
    await db.hostingResourceMonitor.deleteMany({ where: { id, nextSampleAt } })
    return 'skipped'
  }
  if (!await db.hostingResourceMonitor.findFirst({ where: { id, nextSampleAt }, select: { id: true } })) return 'skipped'
  const sample = await observeResource(observation.id, observation.version, { userId, serviceId, scope, metricsOnly: true }).catch(() => null)
  if (!sample) return unavailable()

  return transaction(async tx => {
    const previous = await tx.hostingResourceMonitor.findFirst({ where: { id, nextSampleAt, trafficAlertRevision }, select: alertColumns })
    if (!previous || !await isModuleEnabled('hosting', tx)) return 'skipped'
    const current = await memberObservationOperation(userId, serviceId, tx)
    if (current?.scope !== scope || current.version !== observation.version) return 'skipped'
    const observedAt = new Date(sample.observedAt)
    const { status, uptimeSeconds } = sample.reading
    const network = current.trafficPeriod === 'uptime' && status === 'running' && positiveInteger(uptimeSeconds)
      ? { observedAt, uptimeSeconds, portMbps: current.portMbps, metrics: sample.metrics }
      : undefined
    const baseline = network && await priorProxmoxSample(serviceId, scope, observedAt, tx)
    const interval = baseline && network && proxmoxNetworkInterval(baseline, network, trafficAlertPercent)
    const percents = { cpu: sample.metrics.cpuPercent, ...sample.capacityPercent }
    const highAt: Record<keyof typeof alertColumns, Date | null> = { ...clearedAlerts }
    for (const { field, key } of resources) {
      const supported = current.trafficPeriod === 'uptime' || (current.trafficPeriod === 'billing' && key === 'cpu') || (current.trafficPeriod === 'calendar' && key === 'disk')
      const percent = percents[key]
      if (supported && typeof percent === 'number' && percent >= resourceNoticeThreshold && percent <= 100) highAt[field] = observedAt
    }
    const traffic = sample.includedTraffic
    const account = sample.accountTraffic
    const quotaReached = trafficAlertPercent !== null && (
      (traffic && reachedTrafficAlert(traffic, trafficAlertPercent)) ||
      (account && positiveInteger(account.limitBytes) && reachedQuota(account.usedBytes, account.limitBytes, trafficAlertPercent))
    )
    if (interval?.high || quotaReached)
      highAt.lastHighTrafficAt = observedAt
    const committed = await tx.hostingResourceMonitor.updateMany({
      where: { id, nextSampleAt, trafficAlertRevision, ...previous },
      data: highAt,
    })
    if (!committed.count) return 'skipped'
    const metadata = network && { uptimeSeconds: network.uptimeSeconds, portMbps: network.portMbps }
    const inserted = await storeResourceSample(serviceId, scope, observedAt, { ...sample.metrics, ...(interval?.metrics) }, tx, metadata)
    if (!inserted && interval?.high) {
      await tx.hostingResourceMonitor.updateMany({
        where: { id, nextSampleAt, trafficAlertRevision, lastHighTrafficAt: observedAt }, data: { lastHighTrafficAt: null },
      })
    }
    for (const { field, key, fa, en } of resources) {
      const prior = previous[field]
      if (!highAt[field] || !consecutive(observedAt, prior)) continue
      const accountDisk = current.trafficPeriod === 'calendar' && key === 'disk'
      const labelFa = accountDisk ? 'فضای دیسک حساب' : fa
      const labelEn = accountDisk ? 'account disk space' : en
      await createInboxEvent({
        userId, kind: 'HOSTING',
        dedupeKey: `hosting:resource-${key}:${serviceId}:${scope}:${sample.observedAt.slice(0, 10)}`,
        titleFa: `مصرف بالای ${labelFa} در سرویس`, titleEn: `High service ${labelEn} usage`,
        bodyFa: `مصرف ${labelFa} در دو استعلام دوره‌ای متوالی به ${resourceNoticeThreshold.toLocaleString('fa-IR')}٪ یا بیشتر رسید.`,
        bodyEn: `Service ${labelEn} usage reached ${resourceNoticeThreshold}% or more in two consecutive scheduled readings.`,
        href: `/cloud/dashboard/services/${serviceId}`, channels: [],
      }, tx)
    }
    const month = sample.observedAt.slice(0, 7)
    if (inserted && interval?.high && baseline && current.portMbps !== null && trafficAlertPercent !== null &&
        previous.lastHighTrafficAt && +previous.lastHighTrafficAt === +baseline.observedAt) {
      await createInboxEvent({
        userId, kind: 'HOSTING', dedupeKey: `hosting:resource-bandwidth:${serviceId}:${scope}:${sample.observedAt.slice(0, 10)}`,
        titleFa: 'هشدار سرعت ارسال سرویس', titleEn: 'Service outgoing bandwidth alert',
        bodyFa: `میانگین سرعت ارسال در دو بازهٔ متوالی به ${trafficAlertPercent.toLocaleString('fa-IR')}٪ یا بیشتر از سرعت پورت پلن (${current.portMbps.toLocaleString('fa-IR')} مگابیت‌برثانیه) رسید.`,
        bodyEn: `Average outgoing bandwidth reached ${trafficAlertPercent}% or more of the plan's ${current.portMbps} Mbps port speed in two consecutive intervals.`,
        href: `/cloud/dashboard/services/${serviceId}`, channels: [],
      }, tx)
    }
    if (quotaReached && trafficAlertPercent !== null && highAt.lastHighTrafficAt && consecutive(observedAt, previous.lastHighTrafficAt) &&
        previous.lastHighTrafficAt?.toISOString().startsWith(month)) {
      const accountQuota = current.trafficPeriod === 'calendar'
      await createInboxEvent({
        userId, kind: 'HOSTING', dedupeKey: `hosting:resource-traffic:${serviceId}:${scope}:${month}`,
        titleFa: accountQuota ? 'هشدار مصرف ترافیک حساب' : 'هشدار ترافیک خروجی سرویس',
        titleEn: accountQuota ? 'Account traffic usage alert' : 'Service outgoing traffic alert',
        bodyFa: accountQuota
          ? `ترافیک حساب در دو استعلام دوره‌ای متوالی به ${trafficAlertPercent.toLocaleString('fa-IR')}٪ یا بیشتر از سهمیهٔ ماهانهٔ cPanel رسید.`
          : `ترافیک خروجی در دو استعلام دوره‌ای متوالی به ${trafficAlertPercent.toLocaleString('fa-IR')}٪ یا بیشتر از سهمیهٔ گزارش‌شدهٔ هتزنر رسید.`,
        bodyEn: accountQuota
          ? `Account traffic reached ${trafficAlertPercent}% or more of its monthly cPanel allowance in two consecutive scheduled readings.`
          : `Outgoing traffic reached ${trafficAlertPercent}% or more of the reported Hetzner allowance in two consecutive scheduled readings.`,
        href: `/cloud/dashboard/services/${serviceId}`, channels: [],
      }, tx)
    }
    return inserted ? 'saved' : 'skipped'
  })
}

/** The canonical scheduler calls a bounded read-only batch. Each service claims its own slot. */
export async function sampleHostingResources(now = new Date()) {
  const result = { saved: 0, unavailable: 0, skipped: 0, failed: 0 }
  if (!await isModuleEnabled('hosting')) return result
  const due = await db.hostingResourceMonitor.findMany({
    where: {
      nextSampleAt: { lte: now },
      service: { status: { in: ['ACTIVE', 'SUSPENDED'] }, user: { status: 'ACTIVE', erasedAt: null } },
    },
    orderBy: [{ nextSampleAt: 'asc' }, { serviceId: 'asc' }], take: maxPerRun,
    select: {
      id: true, scope: true, serviceId: true, nextSampleAt: true, trafficAlertPercent: true, trafficAlertRevision: true,
      service: { select: { userId: true } },
    },
  })
  for (let offset = 0; offset < due.length; offset += parallelReads) {
    await Promise.all(due.slice(offset, offset + parallelReads).map(async monitor => {
      try {
        result[await sampleDueService(monitor, now)]++
      } catch (error) {
        result.failed++
        logEvent('warn', 'hosting.resource_sampling_failed', {
          serviceId: monitor.serviceId, errorName: error instanceof Error ? error.name : 'Unknown',
        })
      }
    }))
  }
  return result
}
