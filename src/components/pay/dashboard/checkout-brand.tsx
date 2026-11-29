'use client'

import { useState, type FormEvent } from 'react'
import { checkoutAccents, type PayCheckoutBrandSettings } from '@/modules/billing/domain/pay-checkout-presentation'
import { api, json } from '../client'
import { ErrorNotice, Field } from '../shared'
import s from '../Pay.module.css'

export default function CheckoutBrand({ id, initial }: { id: string; initial: PayCheckoutBrandSettings }) {
  const [current, setCurrent] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setBusy(true); setSaved(false); setError('')
    try {
      const result = await api<PayCheckoutBrandSettings>('/api/pay/checkout-brand', json('PATCH', {
        id, version: current.version, accent: fields.get('accent'), label: fields.get('label'),
      }))
      setCurrent(result); setSaved(true)
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'ظاهر صفحه ذخیره نشد') }
    finally { setBusy(false) }
  }
  return <details className={s.card}>
    <summary>ظاهر صفحهٔ پرداخت</summary>
    <form className={s.stack} onSubmit={submit}>
      <p className={s.muted}>نام پذیرنده در صفحهٔ پرداخت باقی می‌ماند. می‌توانید برای این پایانه رنگ و یک برچسب کوتاه انتخاب کنید.</p>
      <Field label="رنگ صفحهٔ پرداخت"><select name="accent" defaultValue={current.accent} disabled={busy}>
        {Object.entries(checkoutAccents).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></Field>
      <Field label="برچسب اختیاری پایانه"><input name="label" dir="auto" maxLength={48} defaultValue={current.label} disabled={busy} /></Field>
      <div><button type="submit" className={s.secondary} disabled={busy}>{busy ? 'در حال ذخیره…' : 'ذخیره ظاهر پرداخت'}</button></div>
      <ErrorNotice error={error} />
      {saved && <p role="status">ظاهر صفحه ذخیره شد.</p>}
    </form>
  </details>
}
