'use client'

import { useEffect, useState } from 'react'
import type { PayFunnel } from '@/modules/billing/domain/pay-checkout-presentation'
import { api } from './client'
import { ErrorNotice } from './shared'
import s from './Pay.module.css'
import layout from './WorkspaceContent.module.css'
import styles from './CheckoutFunnel.module.css'

const stages = [
  ['issued', 'لینک صادر شد'],
  ['opened', 'صفحه باز شد یا پرداخت جلوتر رفت'],
  ['verified', 'تأیید شماره یا شروع پرداخت'],
  ['started', 'پرداخت شروع شد'],
  ['paid', 'پرداخت تأیید شد'],
] as const
const count = (value: number) => value.toLocaleString('fa-IR')

export default function CheckoutFunnel({ endpoint, query }: { endpoint: string; query: string }) {
  const [open, setOpen] = useState(false)
  const [counts, setCounts] = useState<PayFunnel>()
  const [error, setError] = useState('')
  const params = new URLSearchParams(query)
  params.delete('format')
  params.set('section', 'checkout-funnel')
  const url = endpoint + '?' + params.toString()
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    api<{ counts: PayFunnel }>(url, { cache: 'no-store', signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setCounts(value.counts) })
      .catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'گزارش مراحل دریافت نشد') })
    return () => controller.abort()
  }, [open, url])
  return <details className={layout.panel} onToggle={event => { setOpen(event.currentTarget.open); setError('') }}>
    <summary>گزارش ریزش مراحل پرداخت</summary>
    {open && <div className={s.stack}>
      <p className={s.muted}>گزارش بر اساس تاریخ صدور لینک است. بازشدن صفحه برای لینک‌های قدیمی فقط وقتی از مرحلهٔ بعد قابل استنباط باشد در شمارش می‌آید.</p>
      <div><a className={s.secondary} href={url + '&format=csv'} download>CSV مراحل پرداخت</a></div>
      <ErrorNotice error={error} />
      {!counts && !error && <p role="status">در حال دریافت مراحل…</p>}
      {counts?.issued === 0 && <p>در این بازه لینکی صادر نشده است.</p>}
      {counts && counts.issued > 0 && <>
        <p className={s.muted}>{count(counts.observedOpened)} بازشدن مستقیماً ثبت شده و {count(counts.awaiting)} لینک هنوز در مهلت اولیهٔ پرداخت است.</p>
        <ol className={styles.stages}>{stages.map(([key, label], index) => {
          const before = index > 0 ? counts[stages[index - 1][0]] : counts.issued
          return <li key={key} className={styles.stage}>
            <div><strong>{label}</strong><bdi>{count(counts[key])}</bdi></div>
            <meter aria-label={label} min={0} max={counts.issued} value={counts[key]} />
            {index > 0 && <small>{count(before - counts[key])} لینک از مرحلهٔ قبل هنوز به این مرحله نرسیده است.</small>}
          </li>
        })}</ol>
      </>}
    </div>}
  </details>
}
