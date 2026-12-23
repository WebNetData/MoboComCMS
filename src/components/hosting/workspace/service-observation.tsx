'use client'

import { useRef, useState } from 'react'
import Icon from '@/components/site/Icon'
import { fa, moment } from '@/app/dashboard/services/shared'
import { resourceMetrics, type IncludedTraffic, type ResourceHistory, type ResourceMetrics, type ResourceMonitoringSettings } from '@/modules/hosting/domain/resource-usage'
import ResourceHistoryChart from './resource-history'
import ResourceMonitorControl from './resource-monitor-control'
import { metricLabel, metricValue } from './resource-metric-labels'

type Reading = {
  status: string
  cpu?: number
  memoryMB?: number
  uptimeSeconds?: number
  diskUsed?: string
  diskLimit?: string
  snapshots?: number
  automaticBackup?: boolean
}
type Snapshot = {
  observedAt: string; reading: Reading; metrics?: ResourceMetrics; monitoring?: ResourceHistory | null
  includedTraffic?: IncludedTraffic; accountTrafficLimitBytes?: number
}

function resourceRows(reading: Reading, normalizedDisk: boolean) {
  const rows = [{ label: 'وضعیت ارائه‌دهنده', value: reading.status }]
  if (reading.cpu !== undefined) rows.push({ label: 'پردازنده', value: `${fa(reading.cpu)} هسته` })
  if (reading.memoryMB !== undefined) rows.push({ label: 'حافظهٔ تخصیص‌یافته', value: `${fa(reading.memoryMB)} مگابایت` })
  if (reading.uptimeSeconds !== undefined) rows.push({ label: 'مدت کارکرد', value: `${fa(Math.floor(reading.uptimeSeconds / 60))} دقیقه` })
  if (reading.diskUsed && !normalizedDisk) rows.push({ label: 'فضای استفاده‌شده', value: reading.diskUsed })
  if (reading.diskLimit) rows.push({ label: 'سقف فضای دیسک', value: reading.diskLimit })
  if (reading.snapshots !== undefined) rows.push({ label: 'تعداد اسنپ‌شات‌ها', value: fa(reading.snapshots) })
  if (reading.automaticBackup !== undefined) rows.push({ label: 'پشتیبان‌گیری خودکار', value: reading.automaticBackup ? 'فعال' : 'غیرفعال' })
  return rows
}

export default function ServiceObservation({ serviceId, history, automatic }: {
  serviceId: number; history?: ResourceHistory | null; automatic?: ResourceMonitoringSettings | null
}) {
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const monitoring = snapshot ? snapshot.monitoring : history

  async function refresh() {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/hosting/services/${serviceId}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'observe' }),
      })
      if (response.status === 429) {
        setError('کمی بعد دوباره تلاش کنید.')
        return
      }
      if (!response.ok) throw new Error('Observation unavailable')
      const next: Snapshot = await response.json()
      setSnapshot(next)
    } catch {
      setError('وضعیت سرویس دریافت نشد. دوباره تلاش کنید.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return <section className="hs-panel" aria-labelledby="hs-observation-title">
    <h2 id="hs-observation-title"><Icon name="activity" size={18} />پایش سرویس</h2>
    {snapshot && <>
      {resourceRows(snapshot.reading, snapshot.metrics?.diskMegabytes !== undefined).map(({ label, value }) => <div className="hs-field" key={label}>
        <span className="hs-field-label">{label}</span><b className="hs-field-value"><bdi>{value}</bdi></b>
      </div>)}
      {resourceMetrics.map(metric => {
        const value = snapshot.metrics?.[metric]
        return value === undefined ? null : <div className="hs-field" key={metric}>
          <span className="hs-field-label">{metricLabel[metric]}</span><b className="hs-field-value"><bdi>{metricValue(metric, value)}</bdi></b>
        </div>
      })}
      {snapshot.includedTraffic && <div className="hs-field">
        <span className="hs-field-label">سهمیهٔ ترافیک خروجی گزارش‌شدهٔ هتزنر</span>
        <b className="hs-field-value"><bdi>{metricValue('sentBytes', snapshot.includedTraffic.includedBytes)}</bdi></b>
      </div>}
      {snapshot.accountTrafficLimitBytes !== undefined && <div className="hs-field">
        <span className="hs-field-label">سهمیهٔ ماهانهٔ ترافیک حساب</span>
        <b className="hs-field-value"><bdi>{metricValue('accountTrafficBytes', snapshot.accountTrafficLimitBytes)}</bdi></b>
      </div>}
      <p className="muted" role="status">آخرین استعلام موفق <time dateTime={snapshot.observedAt}>{moment.format(new Date(snapshot.observedAt))}</time></p>
    </>}
    {error && <p className="hs-error" role="alert">{error}</p>}
    {monitoring && <ResourceHistoryChart history={monitoring} />}
    <button type="button" className="btn btn-ghost" aria-disabled={busy} onClick={() => void refresh()}>{busy ? 'در حال دریافت وضعیت…' : 'استعلام وضعیت'}</button>
    {automatic && <ResourceMonitorControl serviceId={serviceId} settings={automatic} />}
  </section>
}
