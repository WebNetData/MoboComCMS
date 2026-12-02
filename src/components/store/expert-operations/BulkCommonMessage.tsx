'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import s from './expert-operations.module.css'

type PreviewOrder = { id: number; eligible: boolean; reason: string; title: string }
type Preview = { token: string; orders: PreviewOrder[]; message: string }
type Result = { id: number; ok: boolean; error?: string }
async function post<T>(body: unknown): Promise<T> {
  const response = await fetch('/api/admin/store/expert-bulk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) throw new Error(result?.error || 'ارسال پیام گروهی ممکن نشد.')
  return result as T
}

export default function BulkCommonMessage({ orderIds, onClear }: { orderIds: number[]; onClear: () => void }) {
  const [message, setMessage] = useState('')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [results, setResults] = useState<Result[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const requestKey = useRef<string | null>(null)
  useEffect(() => { setPreview(null); setResults(null); requestKey.current = null }, [orderIds.join(',')])

  async function inspect(event: FormEvent) {
    event.preventDefault()
    if (!orderIds.length || orderIds.length > 20 || !message.trim()) return
    setBusy(true); setError(''); setResults(null); requestKey.current = null
    try { setPreview(await post<Preview>({ action: 'preview', orderIds, message: message.trim() })) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'پیش‌نمایش پیام تهیه نشد.') }
    finally { setBusy(false) }
  }

  async function send() {
    if (!preview || preview.message !== message.trim() || !preview.orders.some(item => item.eligible)) return
    setBusy(true); setError('')
    const key = requestKey.current || (requestKey.current = crypto.randomUUID())
    try { const result = await post<{ results: Result[] }>({ action: 'send', orderIds, message: preview.message, token: preview.token, requestKey: key }); setResults(result.results) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'ارسال پیام کامل نشد. برای تلاش دوباره از همان پیش‌نمایش استفاده کنید.') }
    finally { setBusy(false) }
  }

  return <section className={`sa-card sa-noprint ${s.manager}`} aria-labelledby="bulk-expert-message-title" aria-busy={busy}>
    <header className="sa-card-head"><div><h2 id="bulk-expert-message-title">پیام مشترک برای سفارش‌ها</h2><small>فقط سفارش‌های مجازی پرداخت‌شده‌ای که خودتان نگه داشته‌اید واجد ارسال هستند.</small></div><span className="sa-tag">{orderIds.length.toLocaleString('fa-IR')} از ۲۰</span></header>
    {error && <p className="sa-notice is-error" role="alert">{error}</p>}
    <form className={s.bulkForm} onSubmit={inspect}>
      <label><span>متن غیرمحرمانه برای همهٔ سفارش‌های مجاز</span><textarea className="input" rows={3} maxLength={1500} value={message} onChange={event => { setMessage(event.target.value); setPreview(null); setResults(null); requestKey.current = null }} disabled={busy} required /></label>
      <small>این ابزار اطلاعات ورود، مبلغ، وضعیت سفارش یا نتیجهٔ تحویل را تغییر نمی‌دهد. پیام برای هر سفارش جداگانه به گفت‌وگو افزوده می‌شود.</small>
      <div className={s.actions}><button className="btn btn-secondary" type="submit" disabled={busy || !orderIds.length || orderIds.length > 20 || !message.trim()}>{busy ? 'در حال بررسی…' : 'بررسی سفارش‌های انتخاب‌شده'}</button><button className="btn btn-ghost" type="button" disabled={busy || !orderIds.length} onClick={onClear}>پاک‌کردن انتخاب</button></div>
    </form>
    {preview && <section className={s.section} aria-label="پیش‌نمایش پیام"><h3>پیش‌نمایش</h3><blockquote>{preview.message}</blockquote><ul className={s.bulkResults}>{preview.orders.map(order => <li key={order.id}><span>{order.title || `سفارش ${order.id.toLocaleString('fa-IR')}`}</span><b className={order.eligible ? s.ok : s.bad}>{order.eligible ? 'آمادهٔ ارسال' : order.reason || 'واجد شرایط نیست'}</b></li>)}</ul><button className="btn btn-primary" type="button" disabled={busy || preview.message !== message.trim() || !preview.orders.some(item => item.eligible)} onClick={() => void send()}>{busy ? 'در حال ارسال…' : `ارسال به ${preview.orders.filter(item => item.eligible).length.toLocaleString('fa-IR')} سفارش مجاز`}</button></section>}
    {results && <section className={s.section} aria-live="polite"><h3>نتیجهٔ ارسال</h3><ul className={s.bulkResults}>{results.map(item => <li key={item.id}><span>سفارش {item.id.toLocaleString('fa-IR')}</span><b className={item.ok ? s.ok : s.bad}>{item.ok ? 'ارسال شد' : item.error || 'ارسال نشد'}</b></li>)}</ul><button className="btn btn-ghost" type="button" onClick={onClear}>پایان کار</button></section>}
  </section>
}
