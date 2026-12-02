'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from '@/platform/routing/navigation'
import s from './SecureRequests.module.css'

type SecureRequest = { id: number; label: string; kind: 'CODE' | 'TEXT'; status: 'OPEN' | 'ANSWERED' | 'CONSUMED' | 'CANCELLED'; expiresAt: string }
type Role = 'staff' | 'customer'

async function call(url: string, method?: 'POST', body?: unknown, signal?: AbortSignal) {
  const response = await fetch(url, { method, signal, cache: 'no-store', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'انجام درخواست ممکن نشد.')
  return result as { requests: SecureRequest[]; value?: string }
}

const STATUS: Record<SecureRequest['status'], string> = { OPEN: 'منتظر پاسخ مشتری', ANSWERED: 'پاسخ مشتری رسیده', CONSUMED: 'مصرف شد', CANCELLED: 'پایان‌یافته' }

export default function SecureRequests({ orderId, role, disabled = false }: { orderId: number; role: Role; disabled?: boolean }) {
  const router = useRouter()
  const [requests, setRequests] = useState<SecureRequest[]>([])
  const [loaded, setLoaded] = useState(false)
  const [label, setLabel] = useState('')
  const [kind, setKind] = useState<'CODE' | 'TEXT'>('CODE')
  const [values, setValues] = useState<Record<number, string>>({})
  const [secret, setSecret] = useState<{ id: number; value: string; orderId: number; expiresAt: string } | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const endpoint = role === 'staff' ? `/api/admin/store/orders/${orderId}/secure-requests` : `/api/store/orders/${orderId}/secure-requests`
  const requestId = useRef(0)
  const mounted = useRef(false)
  useEffect(() => {
    const expiresAt = Math.min(...requests.filter(item => item.status === 'OPEN').map(item => Date.parse(item.expiresAt)).filter(value => value > now))
    if (!Number.isFinite(expiresAt)) return
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, expiresAt - Date.now() + 10))
    return () => window.clearTimeout(timer)
  }, [requests, now])
  useEffect(() => {
    if (!secret) return
    const expiry = Math.min(30_000, Math.max(0, Date.parse(secret.expiresAt) - Date.now()))
    const timer = window.setTimeout(() => setSecret(null), expiry)
    const clearOnBlur = () => setSecret(null)
    window.addEventListener('blur', clearOnBlur)
    return () => { window.clearTimeout(timer); window.removeEventListener('blur', clearOnBlur) }
  }, [secret])
  useEffect(() => { if (secret && secret.orderId !== orderId) setSecret(null) }, [orderId, secret])
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const request = ++requestId.current
    const result = await call(endpoint, undefined, undefined, signal)
    if (!signal?.aborted && request === requestId.current) { setRequests(result.requests); setLoaded(true) }
  }, [endpoint])

  useEffect(() => {
    mounted.current = true
    const controller = new AbortController()
    void refresh(controller.signal).catch(problem => { if (!controller.signal.aborted) { setError(problem instanceof Error ? problem.message : 'درخواست‌ها دریافت نشدند.'); setLoaded(true) } })
    const timer = window.setInterval(() => { if (!document.hidden) void refresh().catch(() => undefined) }, 12_000)
    return () => { mounted.current = false; requestId.current += 1; controller.abort(); window.clearInterval(timer) }
  }, [refresh])

  async function create(event: FormEvent) {
    event.preventDefault(); if (!label.trim() || busy) return
    setBusy(true); setError('')
    try { const result = await call(endpoint, 'POST', { action: 'request', requestKey: crypto.randomUUID(), label: label.trim(), kind }); requestId.current += 1; if (mounted.current) { setRequests(result.requests); setLabel('') } }
    catch (problem) { if (mounted.current) setError(problem instanceof Error ? problem.message : 'ثبت درخواست ممکن نشد.') }
    finally { if (mounted.current) setBusy(false) }
  }

  async function answer(event: FormEvent, item: SecureRequest) {
    event.preventDefault(); const value = values[item.id] || ''
    if (!value.trim() || busy) return
    setBusy(true); setError('')
    try {
      const result = await call(endpoint, 'POST', { id: item.id, value })
      requestId.current += 1
      if (mounted.current) {
        setRequests(result.requests)
        setValues(current => ({ ...current, [item.id]: '' }))
        router.refresh()
      }
    }
    catch (problem) { if (mounted.current) setError(problem instanceof Error ? problem.message : 'ارسال پاسخ ممکن نشد.') }
    finally { if (mounted.current) setBusy(false) }
  }

  async function action(item: SecureRequest, actionName: 'consume' | 'cancel') {
    if (busy) return
    setBusy(true); setError(''); setSecret(null)
    try {
      const result = await call(endpoint, 'POST', { action: actionName, id: item.id })
      requestId.current += 1
      if (mounted.current) { setRequests(result.requests); if (actionName === 'consume' && result.value !== undefined) setSecret({ id: item.id, value: result.value, orderId, expiresAt: item.expiresAt }) }
    } catch (problem) { if (mounted.current) setError(problem instanceof Error ? problem.message : 'انجام درخواست ممکن نشد.') }
    finally { if (mounted.current) setBusy(false) }
  }

  if (!loaded && !error) return <p id={role === 'customer' ? 'order-secure-input' : undefined} className={s.hint} role="status">در حال دریافت درخواست امن…</p>
  return <section className={s.panel} id={role === 'customer' ? 'order-secure-input' : undefined} aria-labelledby={`secure-title-${orderId}`}>
    <header><h4 id={`secure-title-${orderId}`}>درخواست امن اطلاعات</h4><p>کدهای ورود و اطلاعات محرمانه داخل متن گفتگو ارسال نمی‌شوند.</p></header>
    {error && <p className={s.error} role="alert">{error}</p>}
    {requests.length > 0 && <ul className={s.list}>{requests.map(item => <li key={item.id}>
      <div className={s.rowHead}><b>{item.label}</b><span>{item.status === 'OPEN' && Date.parse(item.expiresAt) <= now ? 'مهلت پاسخ تمام شد' : STATUS[item.status]}</span><time>تا {new Date(item.expiresAt).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })}</time></div>
      {role === 'customer' && item.status === 'OPEN' && Date.parse(item.expiresAt) > now && <form className={s.form} onSubmit={event => void answer(event, item)}><label><span>{item.kind === 'CODE' ? 'کد یک‌بارمصرف' : item.label}</span><input className="input" dir="ltr" autoComplete="off" type="password" maxLength={500} value={values[item.id] || ''} onChange={event => setValues(current => ({ ...current, [item.id]: event.target.value }))} /></label><button className="btn btn-primary" type="submit" disabled={disabled || busy || !(values[item.id] || '').trim()}>ارسال امن</button></form>}
      {role === 'staff' && item.status === 'ANSWERED' && <button className="btn btn-primary" type="button" disabled={disabled || busy} onClick={() => void action(item, 'consume')}>مشاهدهٔ یک‌بارهٔ پاسخ</button>}
      {role === 'staff' && item.status === 'OPEN' && Date.parse(item.expiresAt) > now && <button className="btn btn-ghost" type="button" disabled={disabled || busy} onClick={() => void action(item, 'cancel')}>لغو درخواست</button>}
      {secret?.id === item.id && secret.orderId === orderId && item.status === 'CONSUMED' && Date.parse(secret.expiresAt) > now && <div className={s.secret} role="status"><code dir="ltr">{secret.value}</code><button type="button" className="btn btn-ghost" onClick={() => setSecret(null)}>پنهان و پاک‌کردن</button><small>پاسخ از مخزن امن پاک شده است. این مقدار را در گفتگو کپی یا ذخیره نکنید.</small></div>}
    </li>)}</ul>}
    {role === 'staff' && <form className={s.create} onSubmit={create}><label><span>چه چیزی از مشتری لازم است؟</span><input className="input" maxLength={120} value={label} onChange={event => setLabel(event.target.value)} placeholder="مثلاً کد تأیید ورود" /></label><label><span>نوع پاسخ</span><select className="input" value={kind} onChange={event => setKind(event.target.value as 'CODE' | 'TEXT')}><option value="CODE">کد کوتاه و یک‌بارمصرف</option><option value="TEXT">متن محرمانه</option></select></label><button type="submit" className="btn btn-secondary" disabled={disabled || busy || !label.trim()}>درخواست از مشتری</button></form>}
    {role === 'customer' && requests.some(item => item.status === 'OPEN' && Date.parse(item.expiresAt) > now) && <p className={s.hint}>این درخواست زمان‌دار است. پاسخ را فقط در همین فرم امن وارد کنید.</p>}
  </section>
}
