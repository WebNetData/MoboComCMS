'use client'

import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { api, date, money } from './client'
import { Badge, ErrorNotice } from './shared'
import type { PayCheckout } from '@/modules/billing/domain/pay'
import OrderSummary from './checkout/order-summary'
import s from './Pay.module.css'

type LinkedPayment = { id: string; order: string; invoice: string | null; merchant: string; totalRial: string; status: string; expiresAt: string; url: string; details: NonNullable<PayCheckout['order']> }

export default function CustomerPayInvoices() {
  const [data, setData] = useState<{ items: LinkedPayment[]; hasMore: boolean }>()
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    api<{ items: LinkedPayment[]; hasMore: boolean }>('/api/my/pay-invoices', { signal: controller.signal, cache: 'no-store' })
      .then(setData)
      .catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'دریافت فاکتورهای موبوکام پی انجام نشد') })
    return () => controller.abort()
  }, [])
  if (!error && !data?.items.length) return null
  return <section className={`${s.card} ${s.stack}`} aria-label="فاکتورهای موبوکام پی">
    <h2>فاکتورهای موبوکام پی</h2>
    <ErrorNotice error={error} />
    {data?.hasMore && <p className={s.muted}>۵۰ فاکتور اخیر نمایش داده می‌شود.</p>}
    <ul className={s.stack}>{data?.items.map(row => <li key={row.id} className={`${s.card} ${s.stack}`}>
      <div className={s.row}><strong>{row.merchant}</strong><Badge value={row.status} /></div>
      <p>سفارش <bdi>{row.order}</bdi>{row.invoice && <> · فاکتور <bdi>{row.invoice}</bdi></>} · {money(row.totalRial)}</p>
      {row.status === 'PENDING' && <p className={s.muted}>مهلت پرداخت {date(row.expiresAt)}</p>}
      {(row.details.summary || row.details.items.length > 0) && <details><summary>جزئیات سفارش</summary><OrderSummary order={row.details} /></details>}
      <div><Link href={row.url} className={s.secondary}>{row.status === 'PENDING' ? 'ادامهٔ پرداخت' : 'پیگیری سفارش'}</Link></div>
    </li>)}</ul>
  </section>
}
