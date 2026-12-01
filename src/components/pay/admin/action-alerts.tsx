'use client'

import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import type { PayActionAlert, PayActionAlertKind, PayActionAlerts } from '@/modules/billing/domain/pay-reconciliation-day'
import { api } from '../client'
import { ErrorNotice } from '../shared'
import s from '../Pay.module.css'
import layout from '../WorkspaceContent.module.css'
import styles from './DailyBankOperations.module.css'
import OperationalAlerts from './operational-alerts'

const groups: { kind: PayActionAlertKind; label: string; queue: string }[] = [
  { kind: 'BOT_BLOCKED', label: 'تحویل ربات متوقف شده', queue: 'payments?status=BOT_ATTENTION' },
  { kind: 'BOT_UNKNOWN', label: 'نتیجهٔ تحویل ربات نامشخص', queue: 'payments?status=BOT_ATTENTION' },
  { kind: 'SMS_WAIT', label: 'رسید معطل تطبیق پیامک', queue: 'reconciliation' },
]
const root = '/admin/mobocom-pay'
const time = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'short', timeStyle: 'short' })
const format = (n: number) => n.toLocaleString('fa-IR')

function AlertItem({ item }: { item: PayActionAlert }) {
  return <li className={styles.entry}>
    <div><Link href={root + '/payments?payment=' + encodeURIComponent(item.id)}>سفارش <bdi>{item.order}</bdi></Link>
      <span>{item.merchant} · <time dateTime={item.since}>{time.format(new Date(item.since))}</time></span>
    </div>
  </li>
}

export default function ActionAlerts() {
  const [result, setResult] = useState<{ data?: PayActionAlerts; error?: string }>()
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let controller: AbortController | undefined
    function refresh() {
      if (document.hidden || controller) return
      const request = new AbortController()
      controller = request
      api<PayActionAlerts>('/api/admin/mobocom-pay/action-alerts', { signal: request.signal, cache: 'no-store' })
        .then(data => { if (!request.signal.aborted) setResult({ data }) })
        .catch(error => {
          if (!request.signal.aborted) setResult({ error: error instanceof Error ? error.message : 'دریافت هشدارها انجام نشد.' })
        }).finally(() => { controller = undefined })
    }
    refresh()
    const timer = window.setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      controller?.abort()
    }
  }, [revision])

  const data = result?.data
  const hasAlerts = data && (Object.values(data.totals).some(total => total > 0) || data.operational && Object.values(data.operational).some(group => group.total > 0))
  return <section className={`${layout.panel} ${styles.panel}`} aria-labelledby="pay-action-alerts" aria-busy={!result}>
    <div className={layout.sectionHead}><div><h2 id="pay-action-alerts">هشدارهای نیازمند اقدام</h2>
      <p>{data ? <>آخرین بررسی <time dateTime={data.asOf}>{time.format(new Date(data.asOf))}</time> · تهران</> : 'پیگیری دریافت پیامک، بررسی پرداخت و تحویل نتیجه به ربات'}</p></div>
      <button type="button" className={s.secondary} onClick={() => setRevision(value => value + 1)}>تازه‌سازی هشدارها</button>
    </div>
    <ErrorNotice error={result?.error ?? ''} />
    {!result && <p className={styles.muted} role="status">در حال دریافت هشدارها…</p>}
    {data && !hasAlerts && <p className={styles.empty} role="status">هشدار بازی برای پیگیری وجود ندارد.</p>}
    {data && hasAlerts && <div className={styles.grid}>{groups.map(({ kind, label, queue }) => {
      const total = data.totals[kind]
      const items = data.items.filter(item => item.kind === kind)
      return total > 0 && <article key={kind} className={styles.category} data-issue>
        <div className={styles.metric}><strong>{format(total)}</strong><h3>{label}</h3></div>
        {kind === 'SMS_WAIT' && <p className={styles.muted}>رسید دست‌کم ۱۵ دقیقه در انتظار تطبیق مانده است.</p>}
        <ul className={styles.entries}>{items.map(item => <AlertItem key={item.id} item={item} />)}</ul>
        {total > items.length && <p className={styles.muted}>{format(items.length)} مورد از {format(total)} مورد نمایش داده شده است.</p>}
        <Link className={s.secondary} href={root + '/' + queue}>{kind === 'SMS_WAIT' ? 'رفتن به میز مغایرت‌ها' : 'همهٔ موارد تحویل ربات'}</Link>
      </article>
    })}</div>}
    {data?.operational && <OperationalAlerts data={data.operational} />}
  </section>
}
