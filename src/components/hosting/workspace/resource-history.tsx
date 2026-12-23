'use client'

import { useId, useState } from 'react'
import { resourceMetrics, type ResourceHistory, type ResourceMetric } from '@/modules/hosting/domain/resource-usage'
import { moment } from '@/app/dashboard/services/shared'
import { metricLabel, metricValue } from './resource-metric-labels'
import styles from './resource-history.module.css'

function sampleDescription(metric: ResourceMetric, period: ResourceHistory['trafficPeriod']) {
  if (metric === 'accountTrafficBytes') return 'ترافیک کل حساب در ماه میلادی انتخاب‌شده هنگام استعلام'
  if (metric === 'receivedMbps' || metric === 'sentMbps')
    return 'میانگین سرعت شبکه در فاصلهٔ بین دو نمونهٔ متوالی پایش دوره‌ای'
  if (metric === 'receivedBytes' || metric === 'sentBytes') {
    if (period === 'billing') return 'شمارندهٔ ترافیک از آغاز دورهٔ صورتحساب ارائه‌دهنده'
    if (period === 'uptime') return 'شمارندهٔ ترافیک از آخرین راه‌اندازی ماشین'
  }
  return 'حداکثر ۴۸ نمونهٔ ثبت‌شده در هفت روز اخیر'
}

export default function ResourceHistoryChart({ history }: { history: ResourceHistory }) {
  const id = useId()
  const [metric, setMetric] = useState<ResourceMetric>('cpuPercent')
  const available = resourceMetrics.filter(key => history.samples.some(sample => sample.metrics[key] !== undefined))
  const active = available.includes(metric) ? metric : available[0]
  if (!active) return <p className="muted">پس از دریافت مقدار مصرف از ارائه‌دهنده، نمونه‌ها اینجا نمایش داده می‌شوند.</p>

  const samples = history.samples.flatMap(({ observedAt, metrics }) => {
    const value = metrics[active]
    return value === undefined ? [] : [{ observedAt, value }]
  })
  const ceiling = active === 'cpuPercent' ? 100 : Math.max(1, ...samples.map(item => item.value))
  return <details className={styles.history}>
    <summary>روند مصرف ثبت‌شده</summary>
    <div className={styles.body}>
      <label htmlFor={id}>منبع</label>
      <select className="select" id={id} value={active} onChange={event => {
        const selected = available.find(key => key === event.currentTarget.value)
        if (selected) setMetric(selected)
      }}>
        {available.map(key => <option value={key} key={key}>{metricLabel[key]}</option>)}
      </select>
      <p className="muted">{sampleDescription(active, history.trafficPeriod)}</p>
      <ol role="list" className={styles.chart} aria-label={metricLabel[active]}>
        {samples.map(({ observedAt, value }) => <li key={observedAt}>
          <time dateTime={observedAt}>{moment.format(new Date(observedAt))}</time>
          <meter min={0} max={ceiling} value={value} aria-hidden="true" />
          <bdi>{metricValue(active, value)}</bdi>
        </li>)}
      </ol>
    </div>
  </details>
}
