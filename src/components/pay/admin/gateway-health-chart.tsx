'use client'

import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import type { PayGatewayHealth } from '@/modules/billing/domain/pay-gateway-health'
import { api } from '../client'
import s from '../Pay.module.css'
import styles from './GatewayHealthChart.module.css'

const states = [
  { key: 'ready', label: 'مسیر آماده' },
  { key: 'failed', label: 'شروع ناموفق' },
  { key: 'unknown', label: 'نتیجه نامشخص' },
  { key: 'starting', label: 'در حال شروع' },
] as const
const clock = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tehran' })
const stamp = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })
const number = new Intl.NumberFormat('fa-IR')
type Point = PayGatewayHealth['gateways'][number]['points'][number]
const total = (point: Point) => point.ready + point.failed + point.unknown + point.starting
type Result = { data: PayGatewayHealth } | { error: string }

function Trend({ points }: { points: Point[] }) {
  const maximum = Math.max(1, ...points.map(total))
  const hasObservations = points.some(point => total(point) > 0)
  return <figure className={styles.chart} aria-label="روند شروع پرداخت">
    {hasObservations ? <>
      <div className={styles.columns} dir="ltr" aria-hidden="true">
        {points.map((point, index) => <div key={point.at} className={styles.column}>
          <div className={styles.bar}>
            {total(point) === 0 && <span className={styles.empty} />}
            {states.map(({ key, label }) => point[key] > 0 && <span key={key} className={styles[key]}
              title={`${label}: ${number.format(point[key])}`} style={{ blockSize: `${point[key] / maximum * 100}%` }} />)}
          </div>
          <time className={styles.tick} dateTime={point.at}>
            {(index % 3 === 0 || index === points.length - 1) && clock.format(new Date(point.at))}
          </time>
        </div>)}
      </div>
      <figcaption className={s.muted}>ارتفاع ستون تعداد شروع‌های ثبت‌شده در آن بازه را نشان می‌دهد.</figcaption>
      <ul className={styles.legend} role="list">
        {states.map(({ label, key }) => <li key={key}><span aria-hidden="true" className={`${styles.swatch} ${styles[key]}`} />{label}</li>)}
      </ul>
    </> : <p className={s.emptyState}>در بازهٔ نمایش داده‌شده شروع پرداختی برای این درگاه ثبت نشده است.</p>}
    {hasObservations && <details className={styles.details}>
      <summary>جزئیات تعدادها در هر بازه</summary>
      <div className={styles.counts} tabIndex={0} role="region" aria-label="تعداد شروع پرداخت در هر بازه">
        <table>
          <thead><tr><th scope="col">آغاز بازه</th>{states.map(state => <th scope="col" key={state.key}>{state.label}</th>)}</tr></thead>
          <tbody>{points.map(point => <tr key={point.at}>
            <th scope="row"><time dateTime={point.at}>{clock.format(new Date(point.at))}</time></th>
            {states.map(state => <td key={state.key}>{number.format(point[state.key])}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </details>}
  </figure>
}

function ScopedGatewayChart({ memberId }: { memberId: number }) {
  const [result, setResult] = useState<Result>()
  const [revision, setRevision] = useState(0)
  const [pending, setPending] = useState(false)
  const [selectedKey, setSelectedKey] = useState('')

  useEffect(() => {
    let active: AbortController | undefined
    function refresh() {
      if (document.hidden || active) return
      const request = new AbortController()
      active = request
      setPending(true)
      api<PayGatewayHealth>('/api/admin/mobocom-pay/gateway-health', {
        cache: 'no-store', signal: request.signal,
      }).then(data => {
        if (request.signal.aborted) return
        if (data.memberId !== memberId) throw new Error('member changed')
        setResult({ data })
      }).catch(() => {
        if (!request.signal.aborted) setResult({ error: 'پایش درگاه‌ها در دسترس نیست. دوباره تلاش کنید.' })
      }).finally(() => {
        active = undefined
        if (!request.signal.aborted) setPending(false)
      })
    }
    refresh()
    const timer = window.setInterval(refresh, 45_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active?.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [memberId, revision])

  const data = result && 'data' in result ? result.data : undefined
  const selected = data?.gateways.find(gateway => gateway.key === selectedKey) ?? data?.gateways[0]
  return <section className={`${s.card} ${s.stack}`} aria-labelledby="pay-gateway-health-title">
    <h3 id="pay-gateway-health-title">روند شروع پرداخت درگاه‌ها</h3>
    <p className={s.muted}>
      آخرین نتیجهٔ ثبت‌شده برای هر پرداخت نمایش داده می‌شود. «مسیر آماده» یعنی نشانی پرداخت یا دستور واریز آماده شد. این آمار وضعیت اتصال درگاه یا دریافت وجه را تأیید نمی‌کند.
    </p>
    <div className={styles.controls}>
      {data && selected && <label className={`${s.field} ${styles.picker}`}>درگاه
        <select value={selected.key} onChange={event => setSelectedKey(event.target.value)}>
          {data.gateways.map(gateway => <option key={gateway.key} value={gateway.key}>
            {gateway.label} · {gateway.provider} · {gateway.ref}
          </option>)}
        </select>
      </label>}
      <button type="button" className={s.secondary} aria-disabled={pending}
        onClick={() => { if (!pending) setRevision(current => current + 1) }}>
        تازه‌سازی نمودار
      </button>
    </div>
    {!result && <p className={s.muted} role="status">در حال دریافت مشاهدات درگاه‌ها…</p>}
    {result && 'error' in result && <p className={s.notice} role="alert">{result.error}</p>}
    {data && <>
      <p className={`${s.muted} ${styles.stamp}`}>
        از <time dateTime={data.startsAt}>{stamp.format(new Date(data.startsAt))}</time> تا آخرین بررسی
        {' '}<time dateTime={data.asOf}>{stamp.format(new Date(data.asOf))}</time> به وقت تهران.
        {' '}بازه‌های {number.format(data.bucketMinutes)} دقیقه‌ای، آخرین بازه باز است.
      </p>
      {data.truncated && <p className={s.notice}>نمایش محدود به نمونه‌ای از مشاهده‌های این بازه است.</p>}
      {!selected && <p className={s.emptyState}>درگاهی برای نمایش روند وجود ندارد.</p>}
      {selected && <>
        <p className={s.muted}>
          {selected.active === null ? 'وضعیت تنظیمات درگاه مشخص نیست.'
            : selected.active ? 'در تنظیمات فعال است.' : 'در تنظیمات غیرفعال است.'}
        </p>
        <Trend points={selected.points} />
      </>}
    </>}
  </section>
}

export default function GatewayHealthChart() {
  const { data: session, status } = useSession()
  const memberId = Number((session?.user as { id?: number | string } | undefined)?.id)
  return status === 'authenticated' && Number.isSafeInteger(memberId) && memberId > 0
    ? <ScopedGatewayChart key={memberId} memberId={memberId} />
    : null
}
