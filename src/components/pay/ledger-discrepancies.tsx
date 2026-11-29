'use client'

import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import type { PayLedgerDiscrepancy } from '@/modules/billing/domain/pay-report'
import { api, money } from './client'
import { ErrorNotice } from './shared'
import s from './Pay.module.css'
import layout from './WorkspaceContent.module.css'

export default function LedgerDiscrepancies({ endpoint, query, area }: { endpoint: string; query: string; area: 'admin' | 'merchant' }) {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<{ items: PayLedgerDiscrepancy[]; total: number }>()
  const [error, setError] = useState('')
  const params = new URLSearchParams(query)
  params.delete('format')
  params.set('section', 'ledger-discrepancies')
  const url = endpoint + '?' + params.toString()
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    api<{ items: PayLedgerDiscrepancy[]; total: number }>(url, { signal: controller.signal, cache: 'no-store' })
      .then(value => { if (!controller.signal.aborted) setData(value) })
      .catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'دریافت مغایرت‌ها انجام نشد') })
    return () => controller.abort()
  }, [open, url])
  const paymentPath = area === 'admin' ? '/admin/mobocom-pay/payments' : '/pay/merchant/payments'
  return <details className={layout.panel} onToggle={event => { setOpen(event.currentTarget.open); setError('') }}>
    <summary>مغایرت سفارش، سند پرداخت و کیف پول</summary>
    {open && <div className={s.stack}>
      <p className={s.muted}>پرداخت‌های تأییدشده در بازهٔ گزارش با فاکتور، سند وصول و اعتبار ثبت‌شده در کیف پول مقایسه می‌شوند.</p>
      <div><a className={s.secondary} href={url + '&format=csv'} download>CSV گزارش مغایرت</a></div>
      <ErrorNotice error={error} />
      {!data && !error && <p role="status">در حال بررسی اسناد…</p>}
      {data?.total === 0 && <p>در این بازه مغایرتی پیدا نشد.</p>}
      {data && data.total > 0 && <>
        <p>{data.total.toLocaleString('fa-IR')} پرداخت نیازمند بررسی است.{data.total > 25 && ' ۲۵ ردیف آخر در صفحه و تا ۱٬۰۰۰ ردیف در CSV نمایش داده می‌شود.'}</p>
        <ul className={s.stack}>{data.items.slice(0, 25).map(row => <li className={s.card} key={row.paymentId}>
          <p>سفارش <bdi>{row.order}</bdi>{row.invoice && <> · فاکتور <bdi>{row.invoice}</bdi></>} · {money(row.expectedRial)}</p>
          <ul>{row.invoiceMismatch && <li>مبلغ یا وضعیت فاکتور با سفارش هم‌خوانی ندارد.</li>}
            {row.paymentProofMissing && <li>سند وصول منطبق پیدا نشد.</li>}
            {row.walletMismatch && <li>اعتبار کیف پول با مبلغ یا ارز مورد انتظار هم‌خوانی ندارد.</li>}</ul>
          <Link href={paymentPath + '?payment=' + row.paymentId}>پروندهٔ پرداخت</Link>
        </li>)}</ul>
      </>}
    </div>}
  </details>
}
