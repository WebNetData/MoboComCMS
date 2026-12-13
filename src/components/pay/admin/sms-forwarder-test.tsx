'use client'

import { useId, useState, type FormEvent } from 'react'
import Link from '@/components/AppLink'
import type { PaySmsDiagnosticResult, PaySmsDiagnosticStep } from '@/modules/billing/domain/pay-sms-diagnostic'
import { api, json, money } from '../client'
import { ErrorNotice, Field } from '../shared'
import { smsFormatHints } from '../sms-labels'
import s from '../Pay.module.css'
import styles from './SmsForwarderTest.module.css'

const messages: Record<string, string> = {
  ...smsFormatHints,
  BANK_AUTOMATIC_OFF: 'تأیید خودکار حساب مقصد خاموش است.',
  ACCOUNT_MISMATCH: 'شمارهٔ حساب پیام با مقصد منبع برابر نیست یا بین چند حساب مشترک است.',
  NO_UNIQUE_MATCH: 'پیام با الگوی ثبت‌شده برابر نیست.',
  INVALID_AMOUNT: 'مبلغ از متن قابل خواندن نیست.',
  DEBIT: 'پیام برداشت است.',
  NO_EXACT_QUOTE: 'فاکتوری با این حساب مقصد و مبلغ دقیق پیدا نشد.',
  ALREADY_RECEIVED: 'همین پیام قبلاً دریافت شده است.',
  ALREADY_PAID: 'فاکتور مطابق با حساب و مبلغ، قبلاً پرداخت شده است.',
  SOURCE_CHANGED: 'منبع یا نسخهٔ آن با منبع ثبت‌شده روی فاکتور برابر نیست.',
  QUOTE_UNAVAILABLE: 'فاکتور برای تأیید خودکار در وضعیت یا بازهٔ معتبر نیست.',
  NOTICE_BEFORE_PAYMENT_WINDOW: 'شروع پرداخت هنوز تأیید نشده یا زمان بررسی پیش از بازهٔ مجاز است.',
  LATE_TRANSFER: 'زمان بررسی پس از پایان مهلت فاکتور است و واریز به بررسی دستی نیاز دارد.',
  RECEIPT_REJECTED: 'رسید این فاکتور رد شده و پرونده نیاز به بررسی دستی دارد.',
  REVIEW_REQUIRED: 'این واریز نیاز به بررسی دستی دارد.',
  INVOICE_ALREADY_SETTLED: 'فاکتور قبلاً تعیین تکلیف شده است. این واریز را دستی بررسی کنید.',
  PAY_PURCHASE_TIME_REQUIRED: 'برای این پرداخت، مدرک زمان اصلی واریز یا بررسی دستی لازم است.',
  RECEIPT_REQUIRED: 'مشتری هنوز رسید را ارسال نکرده است.',
  EXACT_CANDIDATE: 'نمونه با فاکتور سازگار است. دریافت همسانی برای این منبع پیدا نشد و این آزمون پرداخت را تأیید نمی‌کند.',
  WIRE_SAME: 'اثر انگشت نمونه با پیام ردشده یکسان است. الگوی فعال هنگام دریافت و کد رد را بررسی کنید.',
  WIRE_DIFFERENT: 'متن دریافتی با نمونه فرق دارد. بدنهٔ ارسال‌شده را در تاریخچهٔ گوشی با پیام اصلی مقایسه کنید.',
  WIRE_BREAKS: 'شیوهٔ ثبت شکست خط در گوشی فرق داشته است. تنظیمات تبدیل متن و کدگذاری مجدد را بررسی کنید.',
  WIRE_SEPARATOR: 'گوشی بین خط‌ها علامت اضافه فرستاده است. جایگزینی خط‌ها با علامت را خاموش کنید.',
  WIRE_JOINED: 'گوشی خط‌های پیام را به هم چسبانده است. شکست خط را حفظ کنید یا به فاصله تبدیل کنید.',
  WIRE_QUOTES: 'خود متن پیام داخل گیومهٔ اضافه ارسال شده است. نقل‌قول اضافه را از مقدار پیام حذف کنید.',
  WIRE_ENCODED: 'متن به شکل کدگذاری‌شدهٔ URL رسیده است. کدگذاری URL را برای متن پیام خاموش کنید.',
  WIRE_PLACEHOLDER: 'گوشی خودِ {msg} را فرستاده است. متغیر متن پیامک را در برنامه انتخاب کنید.',
  WIRE_UNAVAILABLE: 'پیام ردشده‌ای با این شناسه برای منبع و حساب انتخاب‌شده در دسترس نیست.',
}

const stepLabels: Record<PaySmsDiagnosticStep['id'], string> = {
  PAYLOAD: 'ساختار درخواست',
  SOURCE: 'احراز منبع پیامک',
  AMOUNT: 'خواندن مبلغ',
  ACCOUNT: 'تشخیص حساب مقصد',
  MATCH: 'یافتن فاکتور',
  TIME: 'بازهٔ پرداخت',
  AUTHORITY: 'شرایط تأیید خودکار',
}

const statusLabels: Record<PaySmsDiagnosticStep['status'], string> = {
  PASS: 'معتبر',
  FAIL: 'شرط برقرار نبود',
  NOT_RUN: 'بررسی نشد',
  UNKNOWN: 'نامشخص',
}

const basisLabels: Record<NonNullable<PaySmsDiagnosticStep['basis']>, string> = {
  EXPLICIT_ACCOUNT: 'شمارهٔ حساب از متن پیامک خوانده شد.',
  SOURCE_BOUND_ACCOUNT: 'حساب از اتصال ثبت‌شدهٔ منبع تعیین شد.',
  FIRST_RECEIPT: 'مبنا، زمان اولین دریافت ثبت‌شده است.',
  SIMULATED_NOW: 'مبنا، زمان اجرای آزمون است.',
}

const stepActions: Record<PaySmsDiagnosticStep['id'], string> = {
  PAYLOAD: 'ساختار JSON و سه فیلد sms، bank و token را بررسی کنید.',
  SOURCE: 'منبع انتخاب‌شده، کد بانک و توکن همان منبع را در تنظیمات مقایسه کنید.',
  AMOUNT: 'قالب واریز و واحد مبلغ در تنظیمات منبع را با پیام بانک مقایسه کنید.',
  ACCOUNT: 'حساب متصل به منبع و شمارهٔ حساب داخل پیامک را مقایسه کنید.',
  MATCH: 'حساب مقصد و مبلغ دقیق را با اطلاعات فاکتور مقایسه کنید.',
  TIME: 'زمان دریافت پیام و مهلت فاکتور را در پروندهٔ پرداخت بررسی کنید.',
  AUTHORITY: 'وضعیت منبع و شرایط تأیید خودکار فاکتور را بررسی کنید.',
}

function nextAction(result: PaySmsDiagnosticResult) {
  if (Object.hasOwn(smsFormatHints, result.code)) return 'پس از اصلاح، بدنهٔ واقعی ارسال را فقط در همین آزمون بررسی کنید.'
  if (result.code === 'DEBIT') return 'برای آزمون تطبیق فاکتور، پیام واریز را وارد کنید.'
  if (result.code === 'ALREADY_RECEIVED') return 'نتیجهٔ ثبت‌شدهٔ پیام را در پایش بانکی بررسی کنید.'
  const failed = result.steps?.find(step => step.status === 'FAIL')
  return failed ? stepActions[failed.id] : undefined
}

function DiagnosticResult({ result }: { result: PaySmsDiagnosticResult }) {
  const action = nextAction(result)
  const message = Object.hasOwn(messages, result.code) ? messages[result.code] : result.message
  return <section className={styles.result} aria-label="نتیجهٔ آزمون پیامک">
    <div className={styles.summary} role="status">
      <strong>{message ?? 'نمونه شرایط تطبیق را ندارد.'}</strong>
      {result.amountRial !== null && <p>مبلغ خوانده‌شده <bdi>{money(result.amountRial)}</bdi></p>}
      <bdi className={styles.code} dir="ltr">{result.code}</bdi>
      {action && <p>{action}</p>}
    </div>
    {!!result.steps?.length && <ol className={styles.steps} role="list" aria-label="مراحل بررسی پیامک">
      {result.steps.map(step => <li className={styles.step} data-status={step.status} key={step.id}>
        <strong>{stepLabels[step.id]}</strong>
        <span className={styles.status}>{statusLabels[step.status]}</span>
        {step.basis && <p>{basisLabels[step.basis]}</p>}
      </li>)}
    </ol>}
    {result.paymentId && <div><Link className={s.secondary} href={`/admin/mobocom-pay/payments?payment=${encodeURIComponent(result.paymentId)}`}>باز کردن پروندهٔ پرداخت</Link></div>}
  </section>
}

export default function SmsForwarderTest({ sources }: { sources: { id: string; label: string }[] }) {
  const helpId = useId()
  const [result, setResult] = useState<PaySmsDiagnosticResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (!sources.length) return null

  function clearResult() {
    setResult(null)
    setError('')
  }

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const values = new FormData(form)
    setBusy(true)
    clearResult()
    try {
      setResult(await api<PaySmsDiagnosticResult>('/api/admin/mobocom-pay/sms-forwarder-test', json('POST', {
        sourceId: values.get('sourceId'), payload: values.get('payload'),
        noticeId: String(values.get('noticeId') ?? '').trim() || undefined,
      })))
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'آزمون انجام نشد.') }
    finally {
      const payload = form.elements.namedItem('payload')
      if (payload instanceof HTMLTextAreaElement) payload.value = ''
      setBusy(false)
    }
  }

  return <form className={`${s.card} ${s.stack}`} onSubmit={run} onChange={clearResult} aria-label="آزمون بدنهٔ SMS Forwarder" aria-busy={busy}>
    <h3>آزمون بدنهٔ SMS Forwarder</h3>
    <p className={s.muted} id={helpId}>بدنهٔ سه‌فیلدی شامل پیام نمونه، شناسهٔ بانک و توکن منبع را وارد کنید. این بررسی آزمایشی است و پرداختی ثبت یا تأیید نمی‌کند.</p>
    <Field label="منبع پیامک"><select name="sourceId" disabled={busy} required>{sources.map(source => <option key={source.id} value={source.id}>{source.label}</option>)}</select></Field>
    <Field label="بدنهٔ درخواست آزمایشی"><textarea name="payload" dir="ltr" aria-describedby={helpId} autoComplete="off" spellCheck={false} readOnly={busy} required rows={5} maxLength={12000} /></Field>
    <Field label="شناسهٔ پیام ردشده (اختیاری)"><input name="noticeId" dir="ltr" readOnly={busy} autoComplete="off" maxLength={36} /></Field>
    <p className={s.muted}>برای مقایسه، شناسه را از پایش بانکی کپی کنید و متن اصلی را با همان خط‌بندی در بدنه بگذارید. با وارد کردن شناسه فقط متن دریافتی مقایسه می‌شود. برای آزمون فاکتور این فیلد را خالی بگذارید.</p>
    <div><button type="submit" className={s.secondary} disabled={busy}>{busy ? 'در حال آزمایش…' : 'آزمایش اتصال و تطبیق'}</button></div>
    <ErrorNotice error={error} />
    {result && <DiagnosticResult result={result} />}
  </form>
}
