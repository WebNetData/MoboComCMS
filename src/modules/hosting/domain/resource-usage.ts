export const resourceMetrics = [
  'cpuPercent', 'memoryBytes', 'diskBytes', 'diskMegabytes', 'receivedBytes', 'sentBytes', 'receivedMbps', 'sentMbps', 'accountTrafficBytes',
] as const
export type ResourceMetric = typeof resourceMetrics[number]
export type ResourceMetrics = Partial<Record<ResourceMetric, number>>
export type ResourceSample = { observedAt: string; metrics: ResourceMetrics }
export type ResourceHistory = { trafficPeriod: 'uptime' | 'billing' | 'calendar' | null; samples: ResourceSample[] }

export const resourceSampleIntervalMs = 15 * 60_000
export const resourceNoticeThreshold = 90
export type ResourceMonitoringSettings = {
  enabled: boolean; cpuAlerts: boolean; trafficAlertPercent?: number | null; trafficAlertPortMbps?: number
  accountQuotaAlerts?: true; cpuOnlyAlerts?: true
}
export type IncludedTraffic = { sentBytes: number; includedBytes: number }
export type AccountTraffic = { usedBytes: number; limitBytes?: number; period: string }
export type ProxmoxNetworkSample = {
  observedAt: Date
  uptimeSeconds: number
  portMbps: number | null
  metrics: ResourceMetrics
}

export function validTrafficAlertPercent(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 100
}

export function includedTraffic(sent: unknown, included: unknown): IncludedTraffic | undefined {
  if (typeof sent !== 'number' || !Number.isSafeInteger(sent) || sent < 0 ||
      typeof included !== 'number' || !Number.isSafeInteger(included) || included <= 0) return undefined
  return { sentBytes: sent, includedBytes: included }
}

export function reachedTrafficAlert(traffic: IncludedTraffic, percent: number): boolean {
  return reachedQuota(traffic.sentBytes, traffic.includedBytes, percent)
}

export function reachedQuota(used: number, quota: number, percent: number): boolean {
  return BigInt(used) * 100n >= BigInt(quota) * BigInt(percent)
}

export function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function counterIncrease(current?: number, prior?: number) {
  return current !== undefined && prior !== undefined && current >= prior ? current - prior : undefined
}

export function proxmoxNetworkInterval(previous: ProxmoxNetworkSample, current: ProxmoxNetworkSample, alertPercent: number | null) {
  const wallMs = +current.observedAt - +previous.observedAt
  const elapsedSeconds = current.uptimeSeconds - previous.uptimeSeconds
  // A missed slot or a different VM start time breaks the measurement interval.
  if (wallMs < resourceSampleIntervalMs - 60_000 || wallMs >= 2 * resourceSampleIntervalMs ||
      elapsedSeconds <= 0 || Math.abs(wallMs - elapsedSeconds * 1000) > 60_000) return undefined

  const received = counterIncrease(current.metrics.receivedBytes, previous.metrics.receivedBytes)
  const sent = counterIncrease(current.metrics.sentBytes, previous.metrics.sentBytes)
  const metrics = cleanResourceMetrics({
    receivedMbps: received === undefined ? undefined : received * 8 / elapsedSeconds / 1_000_000,
    sentMbps: sent === undefined ? undefined : sent * 8 / elapsedSeconds / 1_000_000,
  })
  const port = current.portMbps
  const high = sent !== undefined && port !== null && port === previous.portMbps && alertPercent !== null &&
    BigInt(sent) * 800n >= BigInt(elapsedSeconds) * BigInt(port) * 1_000_000n * BigInt(alertPercent)
  return { metrics, high }
}

export function cleanResourceMetrics(input: unknown): ResourceMetrics {
  if (!input || typeof input !== 'object') return {}
  const value = input as Partial<Record<ResourceMetric, unknown>>
  const metrics: ResourceMetrics = {}
  for (const key of resourceMetrics) {
    const reading = value[key]
    if (typeof reading !== 'number' || reading < 0) continue
    if (key === 'cpuPercent') {
      if (Number.isFinite(reading) && reading <= 100) metrics[key] = Math.round(reading * 10) / 10
    } else if (key === 'sentMbps' || key === 'receivedMbps') {
      if (Number.isFinite(reading) && reading <= Number.MAX_SAFE_INTEGER)
        metrics[key] = Math.round(reading * 100) / 100
    } else if (Number.isSafeInteger(reading)) metrics[key] = reading
  }
  return metrics
}
