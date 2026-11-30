'use client'

import { useState, type FormEvent } from 'react'
import { api, json, money } from '../client'
import { ErrorNotice, Field } from '../shared'
import s from '../Pay.module.css'

type Result = { stage: string; code: string; amountRial: string | null; message?: string }
const messages: Record<string, string> = {
  ACCOUNT_MISMATCH: 'شمارهٔ حساب پیام با مقصد منبع برابر نیست یا بین چند حساب مشترک است.',
  NO_UNIQUE_MATCH: 'پیام با الگوی ثبت‌شده برابر نیست.',
  INVALID_AMOUNT: 'مبلغ از متن قابل خواندن نیست.',
  DEBIT: 'پیام برداشت است.',
  NO_EXACT_QUOTE: 'فاکتوری با این حساب مقصد و مبلغ دقیق پیدا نشد.',
  ALREADY_RECEIVED: 'همین پیام قبلاً وارد صف دریافت شده است.',
  ALREADY_PAID: 'فاکتور هم‌مبلغ قبلاً پرداخت شده است.',
  SOURCE_CHANGED: 'منبع یا نسخهٔ آن با منبع ثبت‌شده روی فاکتور برابر نیست.',
  QUOTE_UNAVAILABLE: 'فاکتور برای تأیید خودکار در وضعیت یا بازهٔ معتبر نیست.',
  NOTICE_BEFORE_PAYMENT_WINDOW: 'اولین دریافت این پیام پیش از شروع مهلت پرداخت یا تأیید شروع پرداخت بوده است.',
  LATE_TRANSFER: 'پیام پس از پایان مهلت فاکتور رسیده و نیاز به بررسی دستی دارد.',
  RECEIPT_REJECTED: 'رسید این فاکتور رد شده و پرونده نیاز به بررسی دستی دارد.',
  REVIEW_REQUIRED: 'این واریز نیاز به بررسی دستی دارد.',
  INVOICE_ALREADY_SETTLED: 'فاکتور قبلاً تعیین تکلیف شده است. این واریز را دستی بررسی کنید.',
  PAY_PURCHASE_TIME_REQUIRED: 'برای این پرداخت، مدرک زمان اصلی واریز یا بررسی دستی لازم است.',
  RECEIPT_REQUIRED: 'مشتری هنوز رسید را ارسال نکرده است.',
  EXACT_CANDIDATE: 'قالب و حساب معتبرند و یک فاکتور هم‌مبلغ برای تطبیق پیدا شد.',
}

export default function SmsForwarderTest({ sources }: { sources: { id: string; label: string }[] }) {
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (!sources.length) return null

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    setBusy(true); setResult(null); setError('')
    try {
      setResult(await api<Result>('/api/admin/mobocom-pay/sms-forwarder-test', json('POST', {
        sourceId: values.get('sourceId'), payload: values.get('payload'),
      })))
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'آزمون انجام نشد.') }
    finally { form.reset(); setBusy(false) }
  }

  return <form className={`${s.card} ${s.stack}`} onSubmit={run} aria-busy={busy}>
    <h3>آزمون بدنهٔ SMS Forwarder</h3>
    <p className={s.muted}>بدنهٔ سه‌فیلدی شامل پیام نمونه، شناسهٔ بانک و توکن منبع را وارد کنید. این آزمون تنظیمات سرور را می‌سنجد و پرداختی ثبت نمی‌کند.</p>
    <Field label="منبع پیامک"><select name="sourceId" required>{sources.map(source => <option key={source.id} value={source.id}>{source.label}</option>)}</select></Field>
    <Field label="بدنهٔ درخواست آزمایشی"><textarea name="payload" dir="ltr" autoComplete="off" spellCheck={false} required rows={5} maxLength={12000} /></Field>
    <div><button type="submit" className={s.secondary} disabled={busy}>{busy ? 'در حال آزمایش…' : 'آزمایش اتصال و تطبیق'}</button></div>
    <ErrorNotice error={error} />
    {result && <div className={s.notice} role="status">
      <strong>{messages[result.code] ?? result.message ?? 'نمونه شرایط تطبیق را ندارد.'}</strong>
      {result.amountRial && <p>مبلغ خوانده‌شده {money(result.amountRial)}</p>}
      <bdi dir="ltr">{result.code}</bdi>
    </div>}
  </form>
}
