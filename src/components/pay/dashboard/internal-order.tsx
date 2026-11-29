'use client'

import { useEffect, useState, type FormEvent } from 'react'
import type { PayInternalOrderView } from '@/modules/billing/domain/pay-order-followup'
import { api, json } from '../client'
import { ErrorNotice, Field } from '../shared'
import s from '../Pay.module.css'

export default function InternalOrder({ paymentId }: { paymentId: string }) {
  const [data, setData] = useState<PayInternalOrderView>()
  const [draft, setDraft] = useState({ reference: '', note: '' })
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const endpoint = '/api/pay/internal-orders/' + paymentId
  useEffect(() => {
    const controller = new AbortController()
    api<PayInternalOrderView>(endpoint, { cache: 'no-store', signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) { setData(value); setDraft(value) } })
      .catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'یادداشت دریافت نشد') })
    return () => controller.abort()
  }, [endpoint, revision])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!data || busy) return
    setBusy(true); setError(''); setSaved(false)
    try {
      const value = await api<PayInternalOrderView>(endpoint, json('PATCH', { ...draft, version: data.version }))
      setData(value); setDraft(value); setSaved(true)
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'ذخیره انجام نشد') }
    finally { setBusy(false) }
  }
  return <section className={s.stack} aria-label="پیگیری داخلی سفارش">
    <h4>پیگیری داخلی سفارش</h4>
    <p className={s.muted}>مرجع و یادداشت فقط در پنل پذیرنده دیده می‌شوند. از مرجع کامل برای جست‌وجوی بعدی استفاده کنید.</p>
    <ErrorNotice error={error} />
    {error && <div><button type="button" className={s.secondary} disabled={busy} onClick={() => {
      setError(''); setData(undefined); setRevision(value => value + 1)
    }}>بارگذاری آخرین نسخه</button></div>}
    {!data && !error && <p role="status">در حال دریافت اطلاعات داخلی…</p>}
    {data && <form className={s.stack} onSubmit={submit}>
      <Field label="مرجع داخلی سفارش"><input dir="auto" name="reference" maxLength={80} disabled={busy} value={draft.reference}
        onChange={event => { setDraft({ ...draft, reference: event.target.value }); setSaved(false) }} /></Field>
      <Field label="یادداشت خصوصی"><textarea dir="auto" name="note" rows={3} maxLength={1000} disabled={busy} value={draft.note}
        onChange={event => { setDraft({ ...draft, note: event.target.value }); setSaved(false) }} /></Field>
      <div><button type="submit" className={s.button} disabled={busy || draft.reference === data.reference && draft.note === data.note}>
        {busy ? 'در حال ذخیره…' : 'ذخیره اطلاعات داخلی'}
      </button></div>
      {saved && <p role="status">اطلاعات داخلی ذخیره شد.</p>}
    </form>}
  </section>
}
