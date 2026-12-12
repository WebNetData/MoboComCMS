'use client'

import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import type { PayReceivingReadiness, ReceivingReadinessCheck } from '@/modules/billing/domain/pay-receiving-readiness'
import { api } from '../client'
import { ErrorNotice, Field } from '../shared'
import s from '../Pay.module.css'
import d from './ReceivingReadiness.module.css'

const titles: Record<ReceivingReadinessCheck['id'], string> = { POLICY: 'سیاست مشترک', GATEWAY: 'درگاه', ACCOUNT: 'حساب مقصد', SOURCE: 'منبع پیامک', TERMINAL: 'پذیرنده و پایانه' }
const states: Record<ReceivingReadinessCheck['status'], string> = { PASS: 'برقرار', BLOCKED: 'نیاز به اصلاح', INFO: 'اطلاع', NOT_RUN: 'بررسی نشد' }
const sourceMessages: Record<string, string> = {
  BANK_AUTOMATIC_OFF: 'تأیید خودکار برای این حساب خاموش است',
  SOURCE_CONFIGURED: 'تنظیمات این منبع با حساب و کاربرد انتخاب‌شده سازگار است', SOURCE_INACTIVE: 'منبع غیرفعال است',
  SOURCE_NOT_VERIFIED: 'بررسی قالب و فیلتر هنوز تأیید نشده است', SOURCE_CONFIG_INVALID: 'قالب یا کلید امن منبع معتبر نیست',
  SOURCE_OWNER_UNAVAILABLE: 'مالک منبع مجوز یا دسترسی لازم را ندارد', SOURCE_ACCOUNT_REQUIRED: 'شماره حساب معتبر و جای‌نگهدار حساب در قالب لازم است', SOURCE_ACCOUNT_MISMATCH: 'حساب منبع با مقصد برابر نیست',
  SOURCE_TIME_PROOF_REQUIRED: 'برای خرید تتر، زمان اصلی واریز باید با قالب زمان‌دار دریافت شود؛ این قالب ساده کافی نیست',
}
type Scope = { gatewayId: string; terminalId: string; bankAccountId: string }

export default function ReceivingReadiness() {
  const [scope, setScope] = useState<Scope>({ gatewayId: '', terminalId: '', bankAccountId: '' })
  const [result, setResult] = useState<PayReceivingReadiness | null>(null)
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [revision, setRevision] = useState(0)
  useEffect(() => {
    const request = new AbortController(), query = new URLSearchParams()
    for (const [key, value] of Object.entries(scope)) if (value) query.set(key, value)
    setLoading(true); setError('')
    api<PayReceivingReadiness>('/api/admin/mobocom-pay/receiving-readiness?' + query, { signal: request.signal, cache: 'no-store' })
      .then(data => { if (!request.signal.aborted) setResult(data) })
      .catch(failure => { if (!request.signal.aborted) setError(failure instanceof Error ? failure.message : 'بررسی آمادگی انجام نشد.') })
      .finally(() => { if (!request.signal.aborted) setLoading(false) })
    return () => request.abort()
  }, [scope, revision])
  return <section id="pay-receiving-readiness" className={`${s.card} ${d.panel}`} aria-labelledby="pay-readiness-title" aria-busy={loading}>
    <div className={d.heading}><div><h2 id="pay-readiness-title">مرکز آمادگی دریافت بانکی</h2><p>درگاه و محل استفاده را انتخاب کنید تا علت آماده نبودن و مسیر اصلاح مشخص شود.</p></div><button type="button" className={s.secondary} disabled={loading} onClick={() => setRevision(value => value + 1)}>بررسی دوبارهٔ آمادگی</button></div>
    <p className={d.note}>این بررسی فقط تنظیمات ذخیره‌شده را می‌سنجد و وجه یا پیامک دریافت نمی‌کند. محدودیت مبلغ، زمان، هویت پرداخت‌کننده و تأیید مالی در خود پرداخت بررسی می‌شوند.</p>
    <ErrorNotice error={error} />
    {loading && <p role="status">در حال بررسی قواعد دریافت…</p>}
    {error && <button type="button" className={s.secondary} onClick={() => setScope({ gatewayId: '', terminalId: '', bankAccountId: '' })}>بازگشت به انتخاب اولیه</button>}
    {result && <fieldset className={d.filters} disabled={loading}>
      <legend>محدودهٔ بررسی تنظیمات</legend>
      <Field label="درگاه مورد بررسی"><select value={result.selection.gatewayId ?? ''} onChange={event => setScope({ ...scope, gatewayId: event.target.value, bankAccountId: '' })}><option value="" disabled>انتخاب درگاه</option>{result.gateways.map(item => <option key={item.id} value={item.id}>{item.name}{!item.active && ' · غیرفعال'}</option>)}</select></Field>
      <Field label="محل استفاده"><select value={result.selection.terminalId ?? ''} onChange={event => setScope({ gatewayId: String(result.selection.gatewayId ?? ''), terminalId: event.target.value, bankAccountId: '' })}><option value="">فاکتور عادی سایت</option>{result.terminals.map(item => <option key={item.id} value={item.id}>{item.merchantName} · {item.name}</option>)}</select></Field>
      <Field label="حساب مورد بررسی"><select value={result.selection.bankAccountId ?? ''} onChange={event => setScope({ gatewayId: String(result.selection.gatewayId ?? ''), terminalId: result.selection.terminalId ?? '', bankAccountId: event.target.value })}><option value="" disabled>حسابی در محدوده نیست</option>{result.accounts.map(item => <option key={item.id} value={item.id}>{item.bankName}{item.cardLast4 && ` · …${item.cardLast4}`} · {item.dedicated ? 'اختصاصی' : 'عمومی'}{!item.active && ' · غیرفعال'}</option>)}</select></Field>
    </fieldset>}
    {!loading && !error && result && <>
      {!result.gateways.length && <p className={d.note}>درگاه دریافت بانکی ثبت نشده است. <Link href="/admin/gateways">ثبت درگاه</Link></p>}
      {result.outcome && <div className={d.outcome} data-ready={result.outcome.automaticConfigured} role="status"><strong>{result.outcome.automaticConfigured ? 'پیکربندی تأیید پیامکی آماده است' : result.outcome.manualFallback ? 'دریافت با بررسی دستی' : 'تنظیمات نیاز به اصلاح دارد'}</strong><p>{result.outcome.message}</p></div>}
      <ol className={d.checks} role="list" aria-label="زنجیرهٔ آمادگی دریافت">{result.checks.map(check => <li key={check.id} data-status={check.status}><div><h3>{titles[check.id]}</h3><span>{states[check.status]}</span></div><p>{check.message}</p><Link href={check.href}>بررسی تنظیمات {titles[check.id]}</Link></li>)}</ol>
      {!!result.sources.length && <details className={d.sources}><summary>وضعیت منابع پیامک همین حساب</summary><ul role="list">{result.sources.map(source => <li key={source.id}><strong>{source.label}</strong><p>{sourceMessages[source.code] ?? 'بررسی این منبع کامل نیست'}</p>{source.canEdit ? <Link href={`/admin/gateways?view=accounts&bankAccountId=${result.selection.bankAccountId}`}>باز کردن اتصال این حساب</Link> : <span>ویرایش با مالک منبع یا مدیر کل است</span>}</li>)}</ul></details>}
      {Object.values(result.truncated).some(Boolean) && <p className={d.note}>بخشی از فهرست طولانی خلاصه شده است: ۱۰۰ درگاه و ۱۰۰ پایانه به‌همراه مورد انتخاب‌شده، حداکثر ۲۰۰ حساب و ۲۰ نمونهٔ منبع نمایش داده می‌شود. نتیجهٔ آمادگی از قواعد سرور به دست می‌آید.</p>}
      {result.outcome && <Link className={s.secondary} href="/admin/mobocom-pay/operations">بررسی دریافت واقعی پیامک و نتیجهٔ مالی</Link>}
    </>}
  </section>
}
