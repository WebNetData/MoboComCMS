'use client'

import { useState, type FormEvent } from 'react'
import Link from '@/components/AppLink'
import type { AdminPayPaymentDetails } from '@/modules/billing/domain/pay'
import { api, json } from '../client'
import { ErrorNotice, Field } from '../shared'
import s from '../Pay.module.css'

export default function PaymentTickets({ id, initialTickets }: { id: string; initialTickets: AdminPayPaymentDetails['supportTickets'] }) {
  const [linked, setLinked] = useState<number>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function attach(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const ticketId = Number(new FormData(event.currentTarget).get('ticketId'))
    if (!Number.isSafeInteger(ticketId) || ticketId < 1) return
    setBusy(true); setError('')
    try { setLinked((await api<{ id: number }>('/api/admin/mobocom-pay/payment-ticket', json('POST', { id, ticketId }))).id) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'اتصال تیکت انجام نشد') }
    finally { setBusy(false) }
  }
  return <section className={s.stack} aria-label="تیکت‌های پرداخت">
    <h4>پشتیبانی و اعتراض به رسید</h4>
    {initialTickets.length > 0 && <ul className={s.stack}>{initialTickets.map(ticket => <li key={ticket.id}>
      <Link href={'/admin/tickets/' + ticket.id}>{ticket.appealedPayReceiptId ? 'اعتراض به رسید' : 'تیکت پرداخت'} · {ticket.id.toLocaleString('fa-IR')}</Link>
    </li>)}</ul>}
    <form onSubmit={attach} className={s.stack}>
      <Field label="شمارهٔ تیکت همین مشتری"><input name="ticketId" dir="ltr" type="number" min={1} max={2147483647} step={1} required /></Field>
      <div><button type="submit" className={s.secondary} disabled={busy}>{busy ? 'در حال اتصال…' : 'اتصال تیکت موجود'}</button></div>
    </form>
    <ErrorNotice error={error} />
    {linked && <p role="status">تیکت متصل شد. <Link href={'/admin/tickets/' + linked}>مشاهدهٔ گفتگو</Link></p>}
  </section>
}
