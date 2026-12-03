'use client'

import { useCallback, useEffect, useState } from 'react'
import { MAX_SERVICE_DESTINATIONS, type ServiceDestination, type ServiceDestinationInput } from '@/modules/store/domain/service-destinations'
import styles from './ServiceDestinations.module.css'

const empty: ServiceDestinationInput = { label: '', email: '', account: '', region: '' }
const fields = [
  { key: 'label', label: 'نام مقصد', max: 80 },
  { key: 'email', label: 'ایمیل', max: 190 },
  { key: 'account', label: 'شناسهٔ حساب', max: 120 },
  { key: 'region', label: 'منطقه', max: 80 },
] as const

export default function ServiceDestinations() {
  const [items, setItems] = useState<ServiceDestination[] | null>(null)
  const [draft, setDraft] = useState<ServiceDestinationInput>(empty)
  const [editing, setEditing] = useState<ServiceDestination | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const reload = useCallback(async () => {
    try {
      const response = await fetch('/api/me/store-destinations', { cache: 'no-store' })
      const body = await response.json().catch(() => null)
      if (!response.ok || !Array.isArray(body?.destinations)) throw Error(body?.error || 'دریافت مقصدها انجام نشد')
      setItems(body.destinations); setError('')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'ارتباط برقرار نشد') }
  }, [])
  useEffect(() => { void reload() }, [reload])
  const reset = () => { setEditing(null); setDraft(empty); setConfirmDelete(null) }
  async function write(method: 'POST' | 'PATCH' | 'DELETE', body: object) {
    setBusy(true); setError(''); setNotice('')
    try {
      const response = await fetch('/api/me/store-destinations', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const result = await response.json().catch(() => null)
      if (!response.ok) { setError(`${result?.error || 'عملیات انجام نشد'}${response.status === 409 ? ' فهرست را تازه کنید و دوباره تلاش کنید.' : ''}`); return }
      if (method === 'DELETE') setItems((current) => current?.filter((item) => item.id !== (body as { id: number }).id) || [])
      else if (result?.destination) setItems((current) => editing ? (current || []).map((item) => item.id === editing.id ? result.destination : item) : [...(current || []), result.destination])
      else { setError('پاسخ ذخیره معتبر نبود؛ فهرست را تازه کنید'); return }
      reset(); setNotice(method === 'DELETE' ? 'مقصد حذف شد' : 'مقصد ذخیره شد')
    } catch { setError('ارتباط برقرار نشد؛ پیش از تلاش دوباره فهرست را تازه کنید') }
    finally { setBusy(false) }
  }
  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!draft.email.trim() && !draft.account.trim() && !draft.region.trim()) { setError('دست‌کم ایمیل، شناسهٔ حساب یا منطقه را وارد کنید'); return }
    void write(editing ? 'PATCH' : 'POST', editing ? { id: editing.id, version: editing.version, destination: draft } : { destination: draft })
  }
  return <section className={styles.page} dir="rtl">
    <header><h1>مقصدهای ذخیره‌شده</h1><p>ایمیل، شناسهٔ حساب یا منطقه را برای استفاده در سفارش‌های بعدی نگه دارید. رمز عبور و کد ورود را اینجا ذخیره نکنید.</p></header>
    {notice && <p role="status">{notice}</p>}
    {error && <div role="alert" className={styles.error}>{error} <button type="button" onClick={() => { reset(); void reload() }} disabled={busy}>تازه‌سازی فهرست</button></div>}
    <div className={styles.layout}>
      <div className={styles.list}>
        <h2>مقصدهای من</h2>
        {items === null ? <p role="status">در حال دریافت مقصدها…</p> : items.length === 0 ? <p>هنوز مقصدی ذخیره نشده است</p> : <ul>{items.map((item) => <li key={item.id}>
          <h3>{item.label}</h3><dl>{fields.slice(1).map(({ key, label }) => item[key] && <div key={key}><dt>{label}</dt><dd><bdi>{item[key]}</bdi></dd></div>)}</dl>
          <div className={styles.actions}><button type="button" disabled={busy} onClick={() => { setEditing(item); setDraft({ label: item.label, email: item.email, account: item.account, region: item.region }); setConfirmDelete(null); setError(''); setNotice('') }}>ویرایش</button>{confirmDelete === item.id ? <><span>این مقصد حذف شود؟</span><button type="button" disabled={busy} onClick={() => void write('DELETE', { id: item.id, version: item.version })}>تأیید حذف</button><button type="button" disabled={busy} onClick={() => setConfirmDelete(null)}>انصراف</button></> : <button type="button" disabled={busy} onClick={() => setConfirmDelete(item.id)}>حذف</button>}</div>
        </li>)}</ul>}
      </div>
      <form className={styles.form} onSubmit={submit}>
        <h2>{editing ? 'ویرایش مقصد' : 'افزودن مقصد'}</h2>
        {fields.map(({ key, label, max }) => <label key={key}><span>{label}{key === 'label' && ' *'}</span><input type={key === 'email' ? 'email' : 'text'} dir={key === 'email' ? 'ltr' : 'auto'} autoComplete="off" required={key === 'label'} maxLength={max} value={draft[key]} disabled={busy} onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))} /></label>)}
        <p>نام و دست‌کم یکی از مشخصات مقصد لازم است</p>
        <div className={styles.actions}><button type="submit" disabled={busy || items === null || (!editing && items.length >= MAX_SERVICE_DESTINATIONS)}>{busy ? 'در حال ذخیره…' : 'ذخیرهٔ مقصد'}</button>{editing && <button type="button" disabled={busy} onClick={reset}>انصراف</button>}</div>
        {items && items.length >= MAX_SERVICE_DESTINATIONS && !editing && <p>حداکثر ۲۵ مقصد قابل ذخیره است</p>}
      </form>
    </div>
  </section>
}
