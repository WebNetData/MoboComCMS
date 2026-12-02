'use client'

import { useId, useState, type RefObject } from 'react'
import { Field, ErrorNotice } from '../shared'
import { api } from '../client'
import { receiptImageQuality } from './receipt-image-quality'
import s from '../Pay.module.css'
import v from '../BankCheckout.module.css'
import { latinDigits } from '@/shared/text/digits'

export default function ReceiptForm<T = unknown>({ dialogRef, endpoint, amountRial, allowDifferentAmount, onSubmitted, onSending }: {
  dialogRef: RefObject<HTMLDialogElement | null>
  endpoint: string
  onSubmitted: (result: T) => void
  onSending?: (value: boolean) => void
  amountRial?: string
  allowDifferentAmount?: boolean
}) {
  const title = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [quality, setQuality] = useState('')
  async function inspectImage(input: HTMLInputElement) {
    const file = input.files?.[0]
    setQuality('')
    if (!file) return
    let message: string
    try { message = await receiptImageQuality(file) }
    catch { message = 'پیش‌نمایش این تصویر باز نشد. یک فایل سالم انتخاب کنید.' }
    if (input.files?.[0] === file && input.isConnected) setQuality(message)
  }
  return <dialog ref={dialogRef} className={v.dialog} aria-labelledby={title} dir="rtl" onCancel={event => { if (busy) event.preventDefault() }}>
    <div className={v.dialogHead}>
      <h2 id={title}>ارسال رسید پرداخت</h2>
      <button type="button" className={s.secondary} disabled={busy} onClick={() => dialogRef.current?.close()}>بستن</button>
    </div>
    <p className={v.muted}>{allowDifferentAmount ? 'رسید و مبلغی که واقعاً واریز کرده‌اید را بفرستید. مبلغ کمتر یا بیشتر فقط پس از بررسی دستی به کیف پول شما در ربات پذیرنده اختصاص می‌یابد؛ ارسال رسید به‌تنهایی خرید سرویس را تأیید نمی‌کند.' : 'اگر مبلغ دقیق را واریز کرده‌اید، تصویر رسید را برای بررسی بفرستید.'}</p>
    <form className={`${s.stack} ${v.receipt}`} onSubmit={async event => {
      event.preventDefault()
      if (busy) return
      const form = event.currentTarget
      const body = new FormData(form)
      if (allowDifferentAmount) {
        const amount = latinDigits(String(body.get('paidAmountToman') || '')).trim()
        if (!/^[1-9][0-9]{0,17}$/.test(amount) || BigInt(amount) * 10n > 9223372036854775807n) { setError('مبلغ واقعی واریز را به تومان کامل و بدون جداکننده وارد کنید'); return }
        body.set('paidAmountRial', (BigInt(amount) * 10n).toString())
        body.delete('paidAmountToman')
      }
      const file = body.get('image')
      if (!(file instanceof File) || file.size < 1 || file.size > 6 * 1024 * 1024) {
        setError('تصویر رسید باید حداکثر ۶ مگابایت باشد')
        return
      }
      setBusy(true)
      onSending?.(true)
      setError('')
      try {
        const result = await api<T>(endpoint, { method: 'POST', body })
        form.reset()
        setQuality('')
        dialogRef.current?.close()
        onSubmitted(result)
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'ارسال رسید ناموفق بود')
      } finally {
        setBusy(false)
        onSending?.(false)
      }
    }}>
      <ErrorNotice error={error} />
      {allowDifferentAmount && <Field label="مبلغ واقعی واریز به تومان"><input name="paidAmountToman" inputMode="numeric" dir="ltr" defaultValue={amountRial ? (BigInt(amountRial) / 10n).toString() : ''} required /></Field>}
      <Field label="نام و نام خانوادگی صاحب کارت مبدأ"><input name="payerName" minLength={3} maxLength={80} autoComplete="name" required /></Field>
      <Field label="تصویر رسید، حداکثر ۶ مگابایت"><input name="image" type="file" accept="image/png,image/jpeg,image/webp" required onChange={event => void inspectImage(event.currentTarget)} /></Field>
      {quality && <p className={s.notice} role="status">{quality}</p>}
      <button className={s.button} type="submit" disabled={busy}>{busy ? 'در حال ارسال…' : 'ارسال رسید برای بررسی'}</button>
    </form>
  </dialog>
}
