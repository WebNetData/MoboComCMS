'use client'

import JalaliDateInput from '@/components/date/JalaliDateInput'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useRouter } from '@/platform/routing/navigation'
import s from './expert-operations.module.css'
import { formatMoney, toMinor } from '@/shared/money'
import OrderAlternatives, { type OrderAlternativesSnapshot } from './OrderAlternatives'

type Role = 'admin' | 'customer'
type Charge = { id: number; version: number; title: string; description: string; amount: string; currency: string; status: 'OFFERED' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED'; paid: boolean; expiresAt: string; invoiceUrl: string | null }
type Case = { id: number; version: number; issueType: string; description: string; status: string; codeId: number | null; resolution: string; createdAt: string }
type Snapshot = { currency: string; delivered: boolean; charges: Charge[]; warranty: { days: number; terms: string; until: string | null; eligible: boolean }; cases: Case[]; codes: { id: number; label: string }[]; alternatives?: OrderAlternativesSnapshot }
const endpoint = (role: Role, id: number) => `/api/${role === 'admin' ? 'admin/store' : 'store'}/orders/${id}/services`
const chargeLabel: Record<Charge['status'], string> = { OFFERED: 'پیشنهاد شده', ACCEPTED: 'پذیرفته شده', REJECTED: 'رد شده', CANCELLED: 'لغو شده' }
const caseLabel: Record<string, string> = { OPEN: 'ثبت شده', IN_PROGRESS: 'در حال بررسی', RESOLVED: 'حل شده', REJECTED: 'رد شده' }
const issueLabel: Record<string, string> = { CODE_INVALID: 'کد کار نمی‌کند', ACTIVATION: 'مشکل فعال‌سازی', FILE: 'مشکل فایل تحویل', OTHER: 'موضوع دیگر' }

async function post<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) throw new Error(result?.error || 'ثبت درخواست ممکن نشد.')
  return result as T
}
const localInput = (iso: string) => { const date = new Date(iso); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 16) }

export default function ServicesPanel({ orderId, role }: { orderId: number; role: Role }) {
  const router = useRouter()
  const url = endpoint(role, orderId)
  const [data, setData] = useState<Snapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [caseKey, setCaseKey] = useState<string | null>(null)
  const [offer, setOffer] = useState({ title: '', description: '', amount: '', expiresAt: localInput(new Date(Date.now() + 24 * 60 * 60_000).toISOString()) })
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const response = await fetch(url, { cache: 'no-store' })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result) throw new Error(result?.error || 'خدمات سفارش دریافت نشد.')
      setData(result as Snapshot)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'خدمات سفارش دریافت نشد.') }
    finally { setLoading(false) }
  }, [url])
  useEffect(() => { void load() }, [load])
  async function mutate(body: Record<string, unknown>, message: string, retryKey?: boolean) {
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await post<Snapshot>(url, body)
      setData(result); setNotice(message); if (retryKey) setCaseKey(null)
      if (role === 'customer') router.refresh()
      return true
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'ثبت درخواست انجام نشد.'); return false }
    finally { setBusy(false) }
  }

  async function makeOffer(event: FormEvent) {
    event.preventDefault()
    const expiresAt = new Date(offer.expiresAt).toISOString()
    if (!offer.title.trim() || !offer.amount || Number(offer.amount) <= 0) return
    const ok = await mutate({ action: 'offer', title: offer.title.trim(), description: offer.description.trim(), amount: offer.amount, expiresAt }, 'پیشنهاد هزینه برای مشتری ارسال شد.')
    if (ok) setOffer(current => ({ ...current, title: '', description: '', amount: '' }))
  }
  async function openCase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const element = event.currentTarget; const form = new FormData(element)
    const key = caseKey || crypto.randomUUID(); setCaseKey(key)
    const body = { action: 'open-case', requestKey: key, issueType: String(form.get('issueType')), description: String(form.get('description')).trim(), ...(form.get('codeId') ? { codeId: Number(form.get('codeId')) } : {}) }
    if (await mutate(body, 'درخواست بررسی ضمانت ثبت شد.', true)) element.reset()
  }

  return <section className={`sa-card ${s.panel}`} id={role === 'customer' ? 'order-additional-services' : undefined} aria-labelledby={`services-${role}-${orderId}`} aria-busy={loading || busy}>
    <header className="sa-card-head"><div><h2 id={`services-${role}-${orderId}`}>{data?.alternatives && (data.alternatives.options.length > 0 || role === 'admin' && data.alternatives.eligible) ? 'جایگزین‌ها، هزینه‌های تکمیلی و ضمانت' : 'هزینه‌های تکمیلی و ضمانت'}</h2><small>{role === 'admin' ? 'پیشنهاد هزینه و رسیدگی به درخواست‌های ضمانت' : 'پیشنهادهای هزینه و درخواست‌های پشتیبانی همین سفارش'}</small></div></header>
    {error && <p className="sa-notice is-error" role="alert">{error}</p>}{notice && <p className="sa-notice is-ok" role="status">{notice}</p>}
    {loading && !data && <p role="status">در حال دریافت خدمات سفارش…</p>}
    {data && <>
      {data.alternatives && <OrderAlternatives data={data.alternatives} currency={data.currency} role={role} busy={busy} mutate={mutate} />}
      <section className={s.section}><h3>ضمانت دیجیتال</h3>{data.warranty.days > 0 || data.warranty.terms ? <><p>{data.warranty.days > 0 ? `مدت ضمانت: ${data.warranty.days.toLocaleString('fa-IR')} روز` : 'ضمانت طبق شرایط زیر'}</p>{data.warranty.until && <time>پایان ضمانت: {new Date(data.warranty.until).toLocaleDateString('fa-IR')}</time>}{data.warranty.terms && <p>{data.warranty.terms}</p>}</> : <p>برای این محصول ضمانتی تعریف نشده است.</p>}</section>
      {role === 'admin' && !data.delivered && <form className={s.section} onSubmit={event => void makeOffer(event)}><h3>پیشنهاد هزینهٔ تکمیلی</h3><div className={s.twoCol}><label><span>عنوان</span><input className="input" value={offer.title} onChange={event => setOffer(current => ({ ...current, title: event.target.value }))} maxLength={120} required disabled={busy} /></label><label><span>مبلغ به {['IRT', 'TMN'].includes(data.currency) ? 'تومان' : data.currency === 'IRR' ? 'ریال' : data.currency}</span><input className="input" type="number" min="0.01" step="0.01" value={offer.amount} onChange={event => setOffer(current => ({ ...current, amount: event.target.value }))} required disabled={busy} /></label></div><label className={s.field}><span>توضیح برای مشتری</span><textarea className="input" rows={2} maxLength={1000} value={offer.description} onChange={event => setOffer(current => ({ ...current, description: event.target.value }))} disabled={busy} /></label><label className={s.field}><span>مهلت پرداخت</span><JalaliDateInput aria-label="مهلت پرداخت" withTime value={offer.expiresAt} onChange={expiresAt => setOffer(current => ({ ...current, expiresAt }))} disabled={busy} required /></label><button className="btn btn-primary" type="submit" disabled={busy || !offer.title.trim() || !offer.amount}>ارسال پیشنهاد هزینه</button></form>}
      <section className={s.section}><h3>پیشنهادهای هزینه</h3>{data.charges.length ? data.charges.map(charge => <article className={s.charge} key={charge.id}><div className={s.expertHeader}><div><b>{charge.title}</b><p>{charge.description}</p></div><span className="sa-tag">{chargeLabel[charge.status]}</span></div><p className={s.amount}><span>{formatMoney(toMinor(charge.amount, charge.currency), charge.currency, 'fa-IR')}</span> {charge.paid && <small>پرداخت شده</small>}</p><time>مهلت: {new Date(charge.expiresAt).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })}</time>{charge.invoiceUrl && <a className="sa-link" href={charge.invoiceUrl} target="_blank" rel="noreferrer">مشاهدهٔ فاکتور</a>}
        {role === 'customer' && charge.status === 'OFFERED' && <div className={s.actions}><button type="button" className="btn btn-primary" disabled={busy || Date.parse(charge.expiresAt) <= Date.now()} onClick={() => void mutate({ action: 'accept', chargeId: charge.id, version: charge.version }, 'پیشنهاد پذیرفته شد و فاکتور آمادهٔ پرداخت است.')}>پذیرش پیشنهاد</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void mutate({ action: 'reject', chargeId: charge.id, version: charge.version }, 'پیشنهاد رد شد.')}>رد پیشنهاد</button></div>}
        {role === 'admin' && charge.status === 'OFFERED' && <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void mutate({ action: 'cancel', chargeId: charge.id, version: charge.version }, 'پیشنهاد لغو شد.')}>لغو پیشنهاد</button>}
      </article>) : <p>هنوز هزینهٔ تکمیلی پیشنهاد نشده است.</p>}</section>
      {role === 'customer' && <section className={s.section}><h3>ثبت درخواست ضمانت</h3>{data.warranty.eligible ? <form className={s.caseForm} onSubmit={event => void openCase(event)}><label><span>موضوع</span><select className="input" name="issueType" defaultValue="CODE_INVALID"><option value="CODE_INVALID">کد کار نمی‌کند</option><option value="ACTIVATION">مشکل فعال‌سازی</option><option value="FILE">مشکل فایل تحویل</option><option value="OTHER">موضوع دیگر</option></select></label>{data.codes.length > 0 && <label><span>کد مربوط</span><select className="input" name="codeId" defaultValue=""><option value="">بدون انتخاب</option>{data.codes.map(code => <option value={code.id} key={code.id}>{code.label}</option>)}</select></label>}<label><span>شرح مشکل</span><textarea className="input" name="description" rows={3} minLength={5} maxLength={2000} required disabled={busy} /></label><button className="btn btn-primary" type="submit" disabled={busy}>ثبت درخواست ضمانت</button></form> : <p>در حال حاضر امکان ثبت درخواست تازه وجود ندارد. درخواست‌های قبلی در ادامه قابل پیگیری هستند.</p>}</section>}
      <section className={s.section}><h3>درخواست‌های ضمانت</h3>{data.cases.length ? data.cases.map(item => <article className={s.case} key={item.id}><header><b>{issueLabel[item.issueType] || item.issueType}</b><span className="sa-tag">{caseLabel[item.status] || item.status}</span></header><p>{item.description}</p><small>{new Date(item.createdAt).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })}{item.codeId ? ` · کد ${item.codeId.toLocaleString('fa-IR')}` : ''}</small>{item.resolution && <p>{item.resolution}</p>}
        {role === 'admin' && ['OPEN', 'IN_PROGRESS'].includes(item.status) && <CaseActions item={item} url={url} busy={busy} onDone={load} onBusy={setBusy} onNotice={setNotice} onError={setError} />}
      </article>) : <p>درخواستی ثبت نشده است.</p>}</section>
    </>}
  </section>
}

function CaseActions({ item, url, busy, onDone, onBusy, onNotice, onError }: { item: Case; url: string; busy: boolean; onDone: () => Promise<void>; onBusy: (value: boolean) => void; onNotice: (value: string) => void; onError: (value: string) => void }) {
  const [status, setStatus] = useState<'IN_PROGRESS' | 'RESOLVED' | 'REJECTED'>(item.status === 'OPEN' ? 'IN_PROGRESS' : 'RESOLVED')
  const [resolution, setResolution] = useState(item.resolution)
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if ((status === 'RESOLVED' || status === 'REJECTED') && resolution.trim().length < 3) return
    onBusy(true); onError(''); onNotice('')
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'case', caseId: item.id, version: item.version, status, resolution }), cache: 'no-store' })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result) throw new Error(result?.error || 'به‌روزرسانی درخواست ضمانت ممکن نشد.')
      onNotice('وضعیت درخواست ضمانت به‌روز شد.'); await onDone()
    } catch (cause) { onError(cause instanceof Error ? cause.message : 'به‌روزرسانی درخواست ضمانت ممکن نشد.') }
    finally { onBusy(false) }
  }
  const replace = async () => {
    onBusy(true); onError(''); onNotice('')
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'replace-code', caseId: item.id, version: item.version }), cache: 'no-store' })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result) throw new Error(result?.error || 'تعویض کد انجام نشد.')
      onNotice('کد جایگزین برای مشتری آماده شد.'); await onDone()
    } catch (cause) { onError(cause instanceof Error ? cause.message : 'تعویض کد انجام نشد.') }
    finally { onBusy(false) }
  }
  return <form className={s.caseActions} onSubmit={event => void submit(event)}><label><span>اقدام روی درخواست</span><select className="input" value={status} onChange={event => setStatus(event.target.value as typeof status)} disabled={busy}><option value="IN_PROGRESS">در حال بررسی</option><option value="RESOLVED">حل شد</option><option value="REJECTED">رد درخواست</option></select></label><label><span>توضیح برای مشتری</span><textarea className="input" rows={2} value={resolution} onChange={event => setResolution(event.target.value)} maxLength={2000} disabled={busy} /></label><div className={s.actions}><button className="btn btn-primary" type="submit" disabled={busy || (status !== 'IN_PROGRESS' && resolution.trim().length < 3)}>ثبت نتیجه</button>{item.codeId && <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => void replace()}>تعویض کد</button>}</div></form>
}
