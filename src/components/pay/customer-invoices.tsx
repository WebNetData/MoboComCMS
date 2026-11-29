'use client'

import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { api, date, money } from './client'
import { Badge, ErrorNotice } from './shared'
import type { PayCheckout } from '@/modules/billing/domain/pay'
import OrderSummary from './checkout/order-summary'
import CustomerRefund from './customer-refund'
import InvoiceMessages from './invoice-messages'
import type { PayRefundSummary } from '@/modules/billing/domain/pay-refund'
import s from './Pay.module.css'

type LinkedPayment = {
  id: string; order: string; invoice: string | null; merchant: string; totalRial: string; status: string; expiresAt: string; url: string
  details: NonNullable<PayCheckout['order']>
  rejectedReceipt: { id: number; reason: string } | null
  refundRequest: PayRefundSummary | null
  canRequestRefund: boolean
  supportTickets: { id: number; status: string; appealedPayReceiptId: number | null }[]
}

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
      {row.rejectedReceipt && <p className={s.notice}>رسید رد شد. {row.rejectedReceipt.reason}</p>}
      <div className={s.actions}>
        <Link href={row.url} className={s.secondary}>{row.status === 'PENDING' ? 'ادامهٔ پرداخت' : 'پیگیری سفارش'}</Link>
        <Link href={'/dashboard/tickets?' + new URLSearchParams({ payPayment: row.id, ...(row.rejectedReceipt && { payReceipt: String(row.rejectedReceipt.id) }) })} className={s.secondary}>
          {row.rejectedReceipt ? 'ثبت اعتراض به رد رسید' : 'درخواست پشتیبانی این پرداخت'}
        </Link>
      </div>
      {(row.canRequestRefund || row.refundRequest) && <CustomerRefund paymentId={row.id} initial={row.refundRequest} />}
      <InvoiceMessages paymentId={row.id} />
      {row.supportTickets.length > 0 && <ul className={s.stack}>{row.supportTickets.map(ticket => <li key={ticket.id}>
        <Link href={'/dashboard/tickets/' + ticket.id}>{ticket.appealedPayReceiptId ? 'پیگیری اعتراض' : 'پیگیری تیکت'} · {ticket.id.toLocaleString('fa-IR')}</Link>
      </li>)}</ul>}
    </li>)}</ul>
  </section>
}
