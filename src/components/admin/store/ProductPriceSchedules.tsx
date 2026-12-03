'use client'

import { useEffect, useRef, useState } from 'react'
import { formatMoney, toMinor } from '@/shared/money'
import { currencyLabel } from '@/shared/money/format'
import JalaliDateInput from '@/components/date/JalaliDateInput'
import styles from './ProductPriceSchedules.module.css'

type Schedule = { id: number; variantId: number | null; currency: string; price: string; compareAt: string; memberPrice: string; activate: boolean; runAt: string; status: string; reason: string; version: number }
type Data = { supported: boolean; currency: string; variants: { id: number; name: string; active: boolean }[]; variantsTruncated: boolean; targets: { variantId: number | null; basis: string }[]; schedules: Schedule[] }
const label: Record<string, string> = { SCHEDULED: 'در انتظار اجرا', APPLIED: 'اجرا شده', CANCELLED: 'لغو شده', CONFLICT: 'نیازمند بازبینی' }
const reasons: Record<string, string> = { AUTHORITY_CHANGED: 'اختیار ثبت‌کننده تغییر کرده است', TARGET_CHANGED: 'محصول یا طرح تغییر کرده است', PRICE_BASIS_CHANGED: 'اطلاعات مبنای قیمت تغییر کرده است' }
const money = (value: string, currency: string) => formatMoney(toMinor(value, currency), currency, 'fa-IR')
const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })

function ScheduleRows({ rows, variants, busy, onCancel }: { rows: Schedule[]; variants: Data['variants']; busy: boolean; onCancel: (row: Schedule) => void }) {
  return <ul className={styles.history} tabIndex={0} aria-label="برنامه‌های قیمت">{rows.map(row => <li key={row.id} data-price-schedule-id={row.id}><div><strong>{row.variantId ? variants.find(variant => variant.id === row.variantId)?.name || 'طرح ثبت‌شده' : 'قیمت پایهٔ محصول'}</strong><span>{money(row.price, row.currency)}{row.activate && ' · همراه انتشار طرح'}</span>{row.compareAt && <span>پیش از تخفیف: {money(row.compareAt, row.currency)}</span>}{row.memberPrice && <span>اعضای ویژه: {money(row.memberPrice, row.currency)}</span>}<time dateTime={row.runAt}>{date.format(new Date(row.runAt))}</time></div><div><b>{label[row.status] || row.status}</b>{row.reason && <span>{reasons[row.reason] || 'برنامه باید دوباره بررسی شود'}</span>}{row.status === 'SCHEDULED' && <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => onCancel(row)}>لغو این برنامه</button>}</div></li>)}</ul>
}

export default function ProductPriceSchedules({ productId }: { productId: number }) {
  const endpoint = `/api/admin/store/products/${productId}/price-schedules`
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false), [revision, setRevision] = useState(0)
  const [variant, setVariant] = useState(''), [price, setPrice] = useState(''), [compareAt, setCompareAt] = useState(''), [memberPrice, setMemberPrice] = useState(''), [runAt, setRunAt] = useState(''), [activate, setActivate] = useState(false)
  const mounted = useRef(false), attempt = useRef<{ key: string; body: Record<string, unknown> } | null>(null)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => {
    const controller = new AbortController()
    fetch(endpoint, { cache: 'no-store', signal: controller.signal }).then(async response => {
      const body = await response.json(); if (!response.ok) throw Error(body.error || 'برنامه‌ها دریافت نشد')
      if (!controller.signal.aborted) setData(body)
    }).catch(error => { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'ارتباط برقرار نشد') })
    return () => controller.abort()
  }, [endpoint, revision])
  // Retry state is rendered after each result; retain the exact body when transport outcome is unknown.
  async function write(method: 'POST' | 'DELETE', body: Record<string, unknown>) {
    setBusy(true); setError(''); setNotice('')
    try {
      const response = await fetch(endpoint, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const result = await response.json().catch(() => null)
      if (!response.ok) { if (response.status < 500 && method === 'POST') attempt.current = null; throw Error(result?.error || 'برنامه ثبت نشد') }
      if (!mounted.current) return
      attempt.current = null; setNotice(method === 'POST' ? 'برنامه ذخیره شد؛ قیمت فعلی هنوز تغییر نکرده است.' : 'برنامه لغو شد؛ سابقه حفظ شد.'); setRevision(value => value + 1)
    } catch (error) { if (mounted.current) setError(error instanceof Error ? error.message : 'نتیجهٔ ثبت مشخص نیست؛ همان درخواست را دوباره بررسی کنید') }
    finally { if (mounted.current) setBusy(false) }
  }
  const target = data?.targets.find(target => target.variantId === (variant ? Number(variant) : null)), selected = data?.variants.find(row => row.id === Number(variant))
  function submit(event: React.FormEvent) {
    event.preventDefault(); if (busy || !target) return
    if (!attempt.current) {
      // The picked wall time is explicitly Tehran time, independent of the admin device timezone.
      const date = new Date(`${runAt}:00+03:30`)
      if (!Number.isFinite(date.getTime())) { setError('زمان اجرای معتبر انتخاب کنید'); return }
      const key = crypto.randomUUID(); attempt.current = { key, body: { requestKey: key, variantId: variant ? Number(variant) : null, price, compareAt, memberPrice, activate, runAt: date.toISOString(), expected: target.basis } }
    }
    void write('POST', attempt.current.body)
  }
  return <section id="sa-price-schedules" tabIndex={-1} className={`sa-card ${styles.panel}`} aria-label="زمان‌بندی قیمت و طرح محصول" aria-busy={busy}>
    <header className="sa-card-head"><div><h2>قیمت و طرح در زمان مشخص</h2><p>قیمت تازه پس از اجرای برنامه اعمال می‌شود؛ قیمت و شرایط خریدهای قبلی حفظ می‌شوند. زمان‌ها به وقت تهران هستند.</p></div><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { setError(''); setRevision(value => value + 1) }}>تازه‌سازی برنامه‌ها</button></header>
    {error && <p role="alert" className="sa-error">{error}</p>}{notice && <p role="status">{notice}</p>}
    {!data ? <p role="status">در حال دریافت برنامه‌های قیمت…</p> : <>
      {!data.supported ? <p>این ابزار برای قیمت‌گذاری ثابت است. قیمت‌گذاری ارزی و مبلغ دلخواه، از قواعد فعلی خود پیروی می‌کنند.</p> : <form onSubmit={submit} className={styles.form}>
        <label>قیمت مورد نظر<select className="input" value={variant} disabled={busy || !!attempt.current} onChange={event => { setVariant(event.target.value); setActivate(false) }}><option value="">قیمت پایهٔ محصول</option>{data.variants.map(row => <option key={row.id} value={row.id}>{row.name}{!row.active ? ' · غیرفعال' : ''}</option>)}</select></label>
        <label>قیمت فروش · {currencyLabel(data.currency, 'fa-IR')}<input className="input" inputMode="decimal" value={price} onChange={event => setPrice(event.target.value)} disabled={busy || !!attempt.current} required /></label>
        <label>قیمت پیش از تخفیف، اختیاری<input className="input" inputMode="decimal" value={compareAt} onChange={event => setCompareAt(event.target.value)} disabled={busy || !!attempt.current} /></label>
        <label>قیمت اعضای ویژه، اختیاری<input className="input" inputMode="decimal" value={memberPrice} onChange={event => setMemberPrice(event.target.value)} disabled={busy || !!attempt.current} /></label>
        <label>زمان اجرا به وقت تهران<JalaliDateInput withTime required value={runAt} onChange={setRunAt} disabled={busy || !!attempt.current} /></label>
        {selected && !selected.active && <label className={styles.check}><input type="checkbox" checked={activate} onChange={event => setActivate(event.target.checked)} disabled={busy || !!attempt.current} />هم‌زمان این طرح غیرفعال منتشر شود</label>}
        <p>قیمت پیش از تخفیف و قیمت ویژهٔ خالی، در زمان اجرا حذف می‌شوند. از یک دقیقه تا ۱۸۰ روز آینده؛ اگر اطلاعات مبنای قیمت یا اختیار ثبت‌کننده تغییر کند، برنامه برای بازبینی متوقف می‌شود. برای هر قیمت یک برنامهٔ در انتظار اجرا مجاز است.</p>
        <button type="submit" className="btn btn-primary" disabled={busy || !price.trim() || !runAt || !target}>{busy ? 'در حال ثبت…' : attempt.current ? 'بررسی دوبارهٔ همان ثبت' : 'ثبت برنامهٔ قیمت'}</button>
      </form>}
      {data.variantsTruncated && <p>تا ۲۰۰ طرح نخست نمایش داده می‌شود.</p>}
      {data.schedules.some(row => row.status === 'SCHEDULED') && <div><h3>در انتظار اجرا</h3><ScheduleRows rows={data.schedules.filter(row => row.status === 'SCHEDULED')} variants={data.variants} busy={busy} onCancel={row => void write('DELETE', { id: row.id, version: row.version })} /></div>}
      {!data.schedules.some(row => row.status === 'SCHEDULED') && <p>برنامه‌ای در انتظار اجرا نیست.</p>}
      <details className={styles.closed}><summary>سوابق برنامه‌های قیمت ({data.schedules.filter(row => row.status !== 'SCHEDULED').length.toLocaleString('fa-IR')})</summary><ScheduleRows rows={data.schedules.filter(row => row.status !== 'SCHEDULED')} variants={data.variants} busy={busy} onCancel={() => undefined} />{data.schedules.filter(row => row.status !== 'SCHEDULED').length >= 50 && <p>۵۰ برنامهٔ اخیر نمایش داده شده است؛ سوابق قبلی در دیتابیس نگهداری می‌شوند.</p>}</details>
    </>}
  </section>
}
