'use client'

import { useState, type FormEvent } from 'react'
import { payRefundStatuses, type PayRefundSummary } from '@/modules/billing/domain/pay-refund'
import { api, json } from './client'
import { ErrorNotice, Field } from './shared'
import s from './Pay.module.css'

export default function CustomerRefund({ paymentId, initial }: { paymentId: string; initial: PayRefundSummary | null }) {
  const [result, setResult] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const reason = new FormData(event.currentTarget).get('reason')
    setBusy(true); setError('')
    try {
      setResult(await api<PayRefundSummary>('/api/my/pay-invoices', json('POST', { paymentId, reason })))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'درخواست ثبت نشد')
    } finally { setBusy(false) }
  }
  if (result) return <div className={s.notice} role="status">
    <strong>بازگشت وجه · {payRefundStatuses[result.status]}</strong>
    {result.decisionNote && <p dir="auto">{result.decisionNote}</p>}
  </div>
  return <details>
    <summary>درخواست بازگشت وجه</summary>
    <form className={s.stack} onSubmit={submit}>
      <Field label="دلیل درخواست"><textarea name="reason" dir="auto" required minLength={8} maxLength={400} rows={3} /></Field>
      <p className={s.muted}>توضیح را بدون شماره کارت یا اطلاعات حساب وارد کنید.</p>
      <div><button className={s.button} disabled={busy} type="submit">{busy ? 'در حال ثبت…' : 'ثبت درخواست بازگشت وجه'}</button></div>
      <ErrorNotice error={error} />
    </form>
  </details>
}
