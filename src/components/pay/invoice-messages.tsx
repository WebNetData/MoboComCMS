'use client'

import { useEffect, useState } from 'react'
import type { PayInvoiceMessage } from '@/modules/billing/domain/pay-order-followup'
import { api, date } from './client'
import { ErrorNotice } from './shared'
import s from './Pay.module.css'

export default function InvoiceMessages({ paymentId }: { paymentId: string }) {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<{ items: PayInvoiceMessage[]; hasMore: boolean }>()
  const [error, setError] = useState('')
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    const params = new URLSearchParams({ messagesFor: paymentId })
    api<{ items: PayInvoiceMessage[]; hasMore: boolean }>('/api/my/pay-invoices?' + params, { cache: 'no-store', signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setData(value) })
      .catch(failure => {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'دریافت پیام‌های فاکتور انجام نشد')
      })
    return () => controller.abort()
  }, [open, paymentId])
  return <details onToggle={event => { setOpen(event.currentTarget.open); setError('') }}>
    <summary>پیام‌های این فاکتور</summary>
    {open && <div className={s.stack}>
      <ErrorNotice error={error} />
      {!data && !error && <p role="status">در حال دریافت پیام‌ها…</p>}
      {data?.items.length === 0 && <p>پیامی در صندوق حساب برای این فاکتور ثبت نشده است.</p>}
      {data?.hasMore && <p className={s.muted}>۵۰ پیام اخیر نمایش داده می‌شود.</p>}
      {data && data.items.length > 0 && <ol className={s.stack}>{data.items.map(item => <li key={item.id}>
        <strong>{item.title}</strong> <time className={s.muted} dateTime={item.at}>{date(item.at)}</time>
        {item.body && <p dir="auto">{item.body}</p>}
      </li>)}</ol>}
    </div>}
  </details>
}
