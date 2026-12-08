'use client'

import { FormEvent, useRef, useState } from 'react'
import { Notice, faDate, send } from '../shared'

export type PlatformLicense = {
  id: number
  slug: string
  status: string
  subscriptionMonths?: number
  entitlementUntil?: string
}

type Props = {
  open: boolean
  reload: () => Promise<boolean>
  onClose: () => void
  onNotice: (tone: 'ok' | 'error', text: string) => void
  onGranted: (key: string) => void
}

function digits(value: string) {
  return value
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
}

function validUserId(value: string) {
  const normalized = digits(value.trim())
  if (!/^[0-9]{1,10}$/.test(normalized)) return null
  const n = Number(normalized)
  return Number.isInteger(n) && n >= 1 && n <= 2147483647 ? n : null
}

export default function PlatformSubscription({ open, reload, onClose, onNotice, onGranted }: Props) {
  const [form, setForm] = useState({ userId: '', months: 1 as 1 | 12, note: '' })
  const [busy, setBusy] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const failed = useRef(false)
  const headingId = 'platform-issuance-heading'
  const regionId = 'platform-issuance-region'

  async function refreshAndReview() {
    if (lock.current) return false
    lock.current = true
    setBusy(true)
    try {
      const ok = await reload()
      failed.current = !ok
      setBlocked(!ok)
      if (ok) setError('')
      else setError('داده‌ها تازه‌سازی نشد؛ پس از بررسی دوباره تلاش کنید.')
      return ok
    } finally { setBusy(false); lock.current = false }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (lock.current || failed.current || blocked) return
    const userId = validUserId(form.userId)
    const note = form.note.trim()
    if (!userId) { setError('شناسهٔ کاربر باید یک عدد صحیح مثبت باشد.'); return }
    if (note.length < 3 || note.length > 300) { setError('دلیل باید بین ۳ تا ۳۰۰ نویسه باشد.'); return }
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const result = await send<{ id: number; key: string }>('/api/admin/repository', 'POST', { op: 'platform.grant', userId, months: form.months, note })
      if (!result.ok) {
        failed.current = true
        setBlocked(true)
        setError(`${result.error} عملیات دوباره خودکار انجام نشد؛ ابتدا داده‌ها را تازه‌سازی و نتیجه را بررسی کنید.`)
        return
      }
      onGranted(result.data.key)
      onNotice('ok', 'اشتراک پایه صادر شد.')
      setForm({ userId: '', months: 1, note: '' })
      await reload()
    } finally { setBusy(false); lock.current = false }
  }

  if (!open) return null

  return <section className="sa-card rp-form" aria-labelledby={headingId} id={regionId} aria-busy={busy}>
    <header className="sa-card-head">
      <div>
        <h2 id={headingId}>صدور اشتراک پایه</h2>
        <p className="sa-sub">صدور دستی برای حساب فعال؛ پرداخت خودکار انجام نمی‌شود.</p>
      </div>
      <button type="button" className="btn btn-ghost" disabled={busy} onClick={onClose}>بستن</button>
    </header>
    {error && <Notice tone="error">{error} <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void refreshAndReview()}>تازه‌سازی و بررسی</button></Notice>}
    <form onSubmit={submit}>
      <fieldset disabled={busy || blocked} className="ad-fields" style={{ border: 0, padding: 0, margin: 0 }}>
        <label className="sa-field"><span>شناسهٔ عددی کاربر</span><input className="input" dir="ltr" inputMode="numeric" maxLength={10} required value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })} /><small className="sa-sub">شناسهٔ حساب فعال را وارد کنید.</small></label>
        <label className="sa-field"><span>مدت اشتراک</span><select className="input" value={form.months} onChange={(e) => setForm({ ...form, months: e.target.value === '12' ? 12 : 1 })}><option value={1}>یک ماه</option><option value={12}>دوازده ماه</option></select></label>
        <label className="sa-field"><span>دلیل صدور</span><input className="input" required minLength={3} maxLength={300} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /><small className="sa-sub">۳ تا ۳۰۰ نویسه؛ برای ثبت ممیزی.</small></label>
        <div className="sa-row-actions"><button type="submit" className="btn btn-primary" disabled={busy || blocked} aria-busy={busy}>{busy ? 'در حال صدور…' : 'صدور اشتراک'}</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={onClose}>انصراف</button></div>
      </fieldset>
    </form>
  </section>
}

export function PlatformRenewal({ row, reload, onNotice }: { row: PlatformLicense; reload: () => Promise<boolean>; onNotice: (tone: 'ok' | 'error', text: string) => void }) {
  const [review, setReview] = useState(false)
  const [ack, setAck] = useState(false)
  const [busy, setBusy] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const failed = useRef(false)
  const months = row.subscriptionMonths === 1 || row.subscriptionMonths === 12 ? row.subscriptionMonths : null
  const cutoff = row.entitlementUntil || ''
  const finiteCutoff = Number.isFinite(new Date(cutoff).getTime())
  const revoked = row.status === 'REVOKED'
  const expired = finiteCutoff && new Date(cutoff).getTime() <= Date.now()
  const state = revoked ? 'باطل' : expired ? 'پایان‌یافته' : 'فعال'
  async function refreshAndReview() {
    if (lock.current) return false
    lock.current = true
    setBusy(true)
    try {
      const ok = await reload()
      failed.current = !ok
      setBlocked(!ok)
      if (ok) { setError(''); setReview(true); setAck(false) }
      else setError('داده‌ها تازه‌سازی نشد؛ پس از بررسی دوباره تلاش کنید.')
      return ok
    } finally { setBusy(false); lock.current = false }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (lock.current || failed.current || blocked || !ack || revoked || !cutoff || !finiteCutoff || !months) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const result = await send<{ entitlementUntil: string }>('/api/admin/repository', 'POST', { op: 'platform.renew', id: row.id, entitlementUntil: cutoff })
      if (!result.ok) {
        failed.current = true
        setBlocked(true)
        setError(`${result.error} ارسال مجدد متوقف شد؛ برای تصمیم دوباره، تازه‌سازی و بررسی کنید.`)
        return
      }
      setAck(false)
      setReview(false)
      onNotice('ok', 'دورهٔ اشتراک تمدید شد.')
      await reload()
    } finally { setBusy(false); lock.current = false }
  }

  return <div className="sa-row-actions" style={{ display: 'block' }}>
    <span className={`sa-state ${revoked ? 'is-bad' : expired ? 'is-warn' : 'is-ok'}`} role="status">{state}</span>
    <span className="sa-sub">{months ? (months === 12 ? 'دوازده ماهه' : 'یک ماهه') : 'مدت نامشخص'}</span>
    {!revoked && cutoff && finiteCutoff && months && !blocked && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { setReview(true); setAck(false); setError('') }}>تمدید دوره</button>}
    {(review || blocked) && <form className="sa-card rp-form" onSubmit={submit} aria-busy={busy}>
      <p>دورهٔ فعلی: <strong>{months ? (months === 12 ? 'دوازده ماهه' : 'یک ماهه') : 'نامشخص'}</strong> · پایان فعلی: <strong dir="ltr">{finiteCutoff ? faDate(cutoff) : 'مشخص نیست'}</strong></p>
      {error && <Notice tone="error">{error} <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void refreshAndReview()}>تازه‌سازی و بررسی</button></Notice>}
      <fieldset disabled={busy || blocked} style={{ border: 0, padding: 0, margin: 0 }}>
        <label><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> پایان فعلی را بررسی کرده‌ام و تمدید این اشتراک را تأیید می‌کنم.</label>
        <div className="sa-row-actions"><button type="submit" className="btn btn-primary" disabled={busy || blocked || !ack}>تأیید تمدید</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { setReview(false); setAck(false) }}>انصراف</button></div>
      </fieldset>
    </form>}
  </div>
}
