'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useRouter } from '@/platform/routing/navigation'
import type { OrderInputAmendments as Data } from '@/modules/store/server/input-amendments'
import { INPUT_AMENDMENT_REASONS } from '@/modules/store/domain/input-amendments'
import styles from './OrderInputAmendments.module.css'

const STATUS: Record<string, string> = { REQUESTED: 'منتظر بررسی کارشناس', ACCEPTED: 'پذیرفته شد', REJECTED: 'پذیرفته نشد', CANCELLED: 'لغو شد', EXPIRED: 'مهلت بررسی پایان یافت' }
const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })

export default function OrderInputAmendments({ orderId, staff = false, onChanged }: { orderId: number; staff?: boolean; onChanged?: () => void }) {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [lineId, setLineId] = useState<number | null>(null)
  const [values, setValues] = useState<Record<string, string>>({})
  const [reason, setReason] = useState('TYPO')
  const request = useRef<{ fingerprint: string; key: string } | null>(null)
  const inFlight = useRef(false)
  const prefix = useId(), router = useRouter()
  const url = `/api/${staff ? 'admin/store' : 'store'}/orders/${orderId}/input-amendments`
  useEffect(() => {
    const controller = new AbortController()
    fetch(url, { signal: controller.signal, cache: 'no-store' }).then(async response => {
      const body = await response.json().catch(() => null)
      if (!response.ok || !Array.isArray(body?.lines) || !Array.isArray(body?.requests)) throw Error(body?.error || 'مشخصات سفارش دریافت نشد')
      if (!controller.signal.aborted) { setData(body); setError('') }
    }).catch(error => { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'ارتباط برقرار نشد') })
    return () => controller.abort()
  }, [url, refresh])
  async function write(body: Record<string, unknown>) {
    if (inFlight.current) return
    inFlight.current = true; setBusy(true); setError(''); setNotice('')
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const result = await response.json().catch(() => null)
      if (!response.ok || !Number.isSafeInteger(result?.id)) throw Error(result?.error || 'نتیجه مشخص نشد؛ فهرست را تازه کنید یا همان درخواست را دوباره بررسی کنید')
      request.current = null; setLineId(null); setValues({}); setNotice(body.action === 'REQUEST' ? 'درخواست برای بررسی کارشناس ثبت شد؛ اطلاعات فعلی تا پذیرش تغییر نمی‌کند' : 'نتیجهٔ درخواست ثبت شد')
      setRefresh(value => value + 1); router.refresh(); onChanged?.()
    } catch (error) { setError(error instanceof Error ? error.message : 'ارتباط برقرار نشد؛ همان درخواست را دوباره بررسی کنید') }
    finally { inFlight.current = false; setBusy(false) }
  }
  const line = data?.lines.find(item => item.lineId === lineId)
  function propose(event: React.FormEvent) {
    event.preventDefault()
    if (!line) return
    const changes = Object.fromEntries(line.fields.filter(field => (values[field.key] || '').trim() !== field.value).map(field => [field.key, values[field.key] || '']))
    if (!Object.keys(changes).length) { setError('دست‌کم یک مشخصه را تغییر دهید'); return }
    const payload = { action: 'REQUEST', lineId: line.lineId, inputVersion: line.inputVersion, reason, changes }, fingerprint = JSON.stringify(payload)
    if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, key: crypto.randomUUID() }
    void write({ ...payload, requestKey: request.current!.key })
  }
  if (!data && !error) return <section id="order-input-amendments" className={styles.panel} aria-busy="true"><h2>اصلاح مشخصات پیش از شروع</h2><p role="status">در حال دریافت اطلاعات…</p></section>
  if (data && !data.lines.some(line => line.fields.length) && !data.requests.length) return null
  return <section id="order-input-amendments" className={styles.panel} aria-labelledby={`${prefix}-heading`}>
    <header><h2 id={`${prefix}-heading`}>اصلاح مشخصات پیش از شروع</h2><p>{staff ? 'درخواست مشتری را پیش از شروع خدمت بررسی کنید؛ پذیرش فقط مشخصات انجام خدمت را تغییر می‌دهد.' : 'اگر مشخصات حساب یا منطقه را اشتباه نوشته‌اید، پیش از شروع خدمت درخواست اصلاح بدهید. تغییر پس از پذیرش کارشناس اعمال می‌شود.'}</p></header>
    {error && <div role="alert" className={styles.feedback}>{error}<button type="button" disabled={busy} onClick={() => setRefresh(value => value + 1)}>تازه‌سازی فهرست</button></div>}
    {notice && <p role="status" className={styles.feedback}>{notice}</p>}
    {data && !data.beforeStart && <p className={styles.hint}>مهلت اصلاح پیش از شروع این خدمت بسته شده است. برای پیگیری از گفت‌وگوی همین سفارش استفاده کنید.</p>}
    {!staff && data && <>
      <p className={styles.hint}>رمز عبور و کد ورود را اینجا ننویسید؛ برای آن‌ها از درخواست امن کارشناس استفاده کنید. مبلغ، گزینهٔ محصول و شرایط خرید تغییر نمی‌کند.</p>
      <ul className={styles.list}>{data.lines.filter(item => item.fields.length > 0).map(item => <li key={item.lineId} className={styles.row}><strong>{item.name}</strong><button type="button" disabled={busy || !item.canRequest} onClick={() => { setLineId(item.lineId); setValues(Object.fromEntries(item.fields.map(field => [field.key, field.value]))); setReason('TYPO'); setError(''); setNotice(''); request.current = null }}>درخواست اصلاح مشخصات</button></li>)}</ul>
      {line && <form className={styles.form} onSubmit={propose}><h3>{line.name}</h3>{line.fields.map(field => <label key={field.key}><span>{field.label}</span>{field.kind === 'textarea' ? <textarea maxLength={2000} rows={3} value={values[field.key] || ''} disabled={busy} onChange={event => setValues(current => ({ ...current, [field.key]: event.target.value }))} /> : <input type={field.kind === 'email' ? 'email' : field.kind === 'url' ? 'url' : 'text'} autoComplete="off" dir={field.kind === 'text' ? 'auto' : 'ltr'} maxLength={500} required={!!field.value.trim()} value={values[field.key] || ''} disabled={busy} onChange={event => setValues(current => ({ ...current, [field.key]: event.target.value }))} />}</label>)}<label><span>دلیل اصلاح</span><select value={reason} onChange={event => setReason(event.target.value)} disabled={busy}>{Object.entries(INPUT_AMENDMENT_REASONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><div className={styles.actions}><button type="submit" className={styles.primary} disabled={busy || !line.canRequest}>{busy ? 'در حال ثبت…' : 'ارسال برای بررسی کارشناس'}</button><button type="button" disabled={busy} onClick={() => setLineId(null)}>انصراف</button></div></form>}
    </>}
    {!!data?.requests.length && <ul className={styles.list}>{data.requests.map(item => <li key={item.id} className={styles.history}>
      <header><div><h3>{data.lines.find(line => line.lineId === item.lineId)?.name || 'محصول سفارش'}</h3><time dateTime={item.createdAt}>{date.format(new Date(item.createdAt))}</time></div><b className={styles.badge}>{STATUS[item.status] || item.status}</b></header>
      <p>{INPUT_AMENDMENT_REASONS[item.reason as keyof typeof INPUT_AMENDMENT_REASONS] || 'اصلاح مشخصات'}</p>
      {item.proposed.length > 0 && <dl className={styles.diff}>{item.proposed.filter(field => field.value !== item.original.find(old => old.key === field.key)?.value).map(field => <div key={field.key}><dt>{field.label}</dt><dd><span>قبلی: <bdi>{item.original.find(old => old.key === field.key)?.value || 'خالی'}</bdi></span><strong>پیشنهادی: <bdi>{field.value || 'خالی'}</bdi></strong></dd></div>)}</dl>}
      {item.status === 'REQUESTED' && <p className={styles.hint}>مهلت بررسی تا {date.format(new Date(item.expiresAt))}؛ شروع کار تا تعیین تکلیف درخواست متوقف می‌ماند.</p>}
      {item.status === 'ACCEPTED' && <p className={styles.hint}>مشخصات پذیرفته‌شده برای انجام خدمت اعمال شد؛ سابقهٔ خرید اولیه محفوظ است.</p>}
      <div className={styles.actions}>{item.canDecide && <><button type="button" className={styles.primary} disabled={busy} onClick={() => void write({ action: 'ACCEPT', id: item.id, version: item.version })}>پذیرش و اعمال مشخصات</button><button type="button" disabled={busy} onClick={() => void write({ action: 'REJECT', id: item.id, version: item.version })}>رد درخواست</button></>}{item.canCancel && <button type="button" disabled={busy} onClick={() => void write({ action: 'CANCEL', id: item.id, version: item.version })}>لغو درخواست اصلاح</button>}</div>
    </li>)}</ul>}
  </section>
}
