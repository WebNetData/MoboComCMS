'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from '@/platform/routing/navigation'
import type { InputReadiness } from '@/modules/store/domain/input-readiness'
import type { SecureRequestView } from '@/modules/store/domain/secure-request'
import SecureDocumentRequest from './SecureDocumentRequest'
import s from './SecureRequests.module.css'

type SecureRequest = SecureRequestView
type Role = 'staff' | 'customer'
type Props = { orderId: number; role: Role; disabled?: boolean }
type AccountLine = { lineId: number; label: string }
type SecureResponse = { requests: SecureRequest[]; value?: string; accountLines?: AccountLine[]; requiresLineSelection?: boolean; readiness?: InputReadiness | null }
type Intent = { action: 'request'; requestKey: string; label: string; kind: SecureRequest['kind']; lineId: number | null }

class RequestError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

async function call(url: string, signal: AbortSignal, body?: string): Promise<SecureResponse> {
  const response = await fetch(url, { signal, cache: 'no-store', ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body } : {}) })
  const result = await response.json().catch(() => null)
  if (!response.ok || !Array.isArray(result?.requests)) {
    throw new RequestError(typeof result?.error === 'string' ? result.error : 'انجام درخواست ممکن نشد.', response.status)
  }
  return result
}

const STATUS: Record<SecureRequest['status'], string> = { OPEN: 'منتظر پاسخ مشتری', ANSWERED: 'پاسخ مشتری رسیده', CONSUMED: 'مصرف شد', CANCELLED: 'پایان‌یافته' }
const READY_TIME = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tehran' })
const DOCUMENT_TIME = new Intl.DateTimeFormat('fa-IR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tehran' })

export default function SecureRequests(props: Props) {
  return <SecureRequestsPanel key={`${props.role}-${props.orderId}`} {...props} />
}

function SecureRequestsPanel({ orderId, role, disabled = false }: Props) {
  const router = useRouter()
  const [requests, setRequests] = useState<SecureRequest[]>([])
  const [readiness, setReadiness] = useState<InputReadiness | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [label, setLabel] = useState('')
  const [kind, setKind] = useState<SecureRequest['kind']>('CODE')
  const [accountLines, setAccountLines] = useState<AccountLine[]>([])
  const [requiresLineSelection, setRequiresLineSelection] = useState(false)
  const [lineSelection, setLineSelection] = useState('')
  const [pendingCreate, setPendingCreate] = useState<string | null>(null)
  const [values, setValues] = useState<Record<number, string>>({})
  const [secret, setSecret] = useState<{ id: number; value: string; orderId: number; expiresAt: string } | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [readError, setReadError] = useState('')
  const endpoint = role === 'staff' ? `/api/admin/store/orders/${orderId}/secure-requests` : `/api/store/orders/${orderId}/secure-requests`
  const requestId = useRef(0)
  const lifecycle = useRef<AbortController | null>(null)
  const writing = useRef(false)
  const revealEpoch = useRef(0)
  const retryButton = useRef<HTMLButtonElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const chosenLine = accountLines.find(line => String(line.lineId) === lineSelection)
  const readyUntil = readiness?.expiresAt ? Date.parse(readiness.expiresAt) : 0
  const isReady = readyUntil > now
  useEffect(() => {
    const expiresAt = Math.min(...requests.filter(item => item.status === 'OPEN' || item.kind === 'DOCUMENT' && item.status === 'ANSWERED').map(item => Date.parse(item.expiresAt)).filter(value => value > now))
    if (!Number.isFinite(expiresAt)) return
    const timer = window.setTimeout(() => {
      const currentTime = Date.now()
      setNow(currentTime)
      setValues(current => Object.fromEntries(requests.filter(item => item.status === 'OPEN' && Date.parse(item.expiresAt) > currentTime
        && Object.hasOwn(current, item.id)).map(item => [item.id, current[item.id]])))
    }, Math.max(0, expiresAt - Date.now() + 10))
    return () => window.clearTimeout(timer)
  }, [requests, now])
  useEffect(() => {
    if (!readyUntil) return
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, readyUntil - Date.now() + 10))
    return () => window.clearTimeout(timer)
  }, [readyUntil])
  useEffect(() => {
    if (!secret) return
    const expiry = Math.min(30_000, Math.max(0, Date.parse(secret.expiresAt) - Date.now()))
    const timer = window.setTimeout(() => setSecret(null), expiry)
    return () => window.clearTimeout(timer)
  }, [secret])
  useEffect(() => {
    const clearOnBlur = () => { revealEpoch.current += 1; setSecret(null); setValues({}) }
    window.addEventListener('blur', clearOnBlur)
    return () => window.removeEventListener('blur', clearOnBlur)
  }, [])
  useEffect(() => { if (pendingCreate && !busy && loaded && !disabled) retryButton.current?.focus({ preventScroll: true }) }, [pendingCreate, busy, loaded, disabled])

  useLayoutEffect(() => {
    const controller = new AbortController()
    lifecycle.current = controller
    return () => controller.abort()
  }, [])

  const refresh = useCallback(async (signal: AbortSignal) => {
    const request = ++requestId.current
    try {
      const result = await call(endpoint, signal)
      if (signal.aborted || request !== requestId.current) return
      setRequests(result.requests)
      setReadiness(result.readiness ?? null)
      setLoaded(true)
      setReadError('')
      if (role === 'staff') {
        const lines = Array.isArray(result.accountLines) ? result.accountLines : []
        setAccountLines(lines)
        setRequiresLineSelection(result.requiresLineSelection === true)
        setLineSelection(current => lines.some(line => String(line.lineId) === current) ? current : '')
      }
    } catch (problem) {
      if (signal.aborted || request !== requestId.current) return
      setLoaded(false)
      setReadError(problem instanceof Error ? problem.message : 'درخواست‌ها دریافت نشدند.')
    }
  }, [endpoint, role])

  useEffect(() => {
    const signal = lifecycle.current?.signal
    if (!signal) return
    void refresh(signal)
    const timer = window.setInterval(() => { if (!document.hidden && !writing.current) void refresh(signal) }, 12_000)
    return () => window.clearInterval(timer)
  }, [refresh])

  async function changeReadiness() {
    const signal = lifecycle.current?.signal
    if (!signal || signal.aborted || disabled || writing.current || !loaded || !readiness) return
    writing.current = true
    requestId.current += 1
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/store/orders/${orderId}/input-readiness`, {
        method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: isReady ? 'withdraw' : 'ready', expected: readiness.revision }),
      })
      const result = await response.json().catch(() => null)
      if (signal.aborted) return
      if (!response.ok || !result?.readiness) throw new Error(result?.error || 'وضعیت آمادگی ثبت نشد.')
      setReadiness(result.readiness)
      setNow(Date.now())
    } catch (problem) {
      if (!signal.aborted) {
        setError(problem instanceof Error ? problem.message : 'وضعیت آمادگی ثبت نشد.')
        void refresh(signal)
      }
    } finally {
      writing.current = false
      if (!signal.aborted) setBusy(false)
    }
  }

  async function sendCreate(body: string) {
    const signal = lifecycle.current?.signal
    if (!signal || signal.aborted || disabled || writing.current || !loaded) return
    writing.current = true; requestId.current += 1
    title.current?.focus({ preventScroll: true })
    setBusy(true); setError('')
    try {
      const result = await call(endpoint, signal, body)
      if (signal.aborted) return
      setRequests(result.requests)
      setPendingCreate(null); setLabel(''); setLineSelection('')
      void refresh(signal)
    } catch (problem) {
      if (signal.aborted) return
      if (problem instanceof RequestError && problem.status >= 400 && problem.status < 500 && ![408, 425, 429].includes(problem.status)) {
        setPendingCreate(null)
        setLoaded(false)
        setError(problem.message)
        void refresh(signal)
      } else setPendingCreate(body)
    } finally { writing.current = false; if (!signal.aborted) setBusy(false) }
  }

  function create(event: FormEvent) {
    event.preventDefault()
    if (!label.trim() || disabled || writing.current || pendingCreate || !loaded || (requiresLineSelection && !chosenLine)) return
    if (!globalThis.crypto?.randomUUID) { setError('ثبت درخواست امن در این مرورگر در دسترس نیست'); return }
    const intent: Intent = { action: 'request', requestKey: crypto.randomUUID(), label: label.trim(), kind, lineId: chosenLine?.lineId ?? null }
    void sendCreate(JSON.stringify(intent))
  }

  async function answer(event: FormEvent, item: SecureRequest) {
    event.preventDefault(); const value = values[item.id] || ''
    const signal = lifecycle.current?.signal
    if (!signal || signal.aborted || disabled || !value.trim() || writing.current || Date.parse(item.expiresAt) <= Date.now()) return
    writing.current = true; requestId.current += 1
    setBusy(true); setError('')
    try {
      const result = await call(endpoint, signal, JSON.stringify({ id: item.id, value }))
      if (!signal.aborted) {
        setRequests(result.requests)
        setValues(current => ({ ...current, [item.id]: '' }))
        router.refresh()
      }
    }
    catch (problem) { if (!signal.aborted) setError(problem instanceof Error ? problem.message : 'ارسال پاسخ ممکن نشد.') }
    finally {
      writing.current = false
      if (!signal.aborted) setBusy(false)
    }
  }

  async function action(item: SecureRequest, actionName: 'consume' | 'cancel') {
    const signal = lifecycle.current?.signal
    if (!signal || signal.aborted || disabled || writing.current) return
    const epoch = revealEpoch.current
    writing.current = true; requestId.current += 1
    setBusy(true); setError(''); setSecret(null)
    try {
      const result = await call(endpoint, signal, JSON.stringify({ action: actionName, id: item.id }))
      if (!signal.aborted) {
        setRequests(result.requests)
        if (actionName === 'consume' && typeof result.value === 'string' && epoch === revealEpoch.current && Date.parse(item.expiresAt) > Date.now()) {
          setSecret({ id: item.id, value: result.value, orderId, expiresAt: item.expiresAt })
        }
      }
    } catch (problem) { if (!signal.aborted) setError(problem instanceof Error ? problem.message : 'انجام درخواست ممکن نشد.') }
    finally { writing.current = false; if (!signal.aborted) setBusy(false) }
  }

  if (!loaded && !readError && !error && !pendingCreate && requests.length === 0) return <p id={role === 'customer' ? 'order-secure-input' : undefined} className={s.hint} role="status">در حال دریافت درخواست امن…</p>
  const createLocked = disabled || busy || !loaded || !!pendingCreate
  const lineLabelId = `secure-line-label-${orderId}`
  const lineHintId = `secure-line-hint-${orderId}`
  const refreshDocuments = async () => {
    if (lifecycle.current) await refresh(lifecycle.current.signal)
    router.refresh()
  }
  return <section className={s.panel} id={role === 'customer' ? 'order-secure-input' : undefined} aria-labelledby={`secure-title-${orderId}`}>
    <header><h4 id={`secure-title-${orderId}`} ref={title} tabIndex={-1}>درخواست امن اطلاعات</h4><p>کدهای ورود و اطلاعات محرمانه داخل متن گفتگو ارسال نمی‌شوند.</p></header>
    {readiness && loaded && (role === 'customer' || isReady) && <div className={s.readiness}>
      <p role="status">{isReady ? <>
        {role === 'customer' ? 'آمادگی شما به کارشناس اعلام شد تا ' : 'خریدار آمادهٔ پاسخ است تا '}
        <time dateTime={readiness.expiresAt ?? undefined}>{READY_TIME.format(readyUntil)}</time>
      </> : 'آمادگی خود را برای پاسخ‌گویی در پنج دقیقهٔ آینده به کارشناس اعلام کنید.'}</p>
      {role === 'customer' && <button className="btn btn-secondary" type="button" disabled={busy || disabled} onClick={() => void changeReadiness()}>
        {isReady ? 'برداشتن اعلام آمادگی' : 'آمادهٔ پاسخ هستم'}
      </button>}
    </div>}
    {error && <p className={s.error} role="alert">{error}</p>}
    {readError && <p className={s.error} role="alert">{readError}</p>}
    {requests.length > 0 && <ul className={s.list}>{requests.map(item => <li key={item.id}>
      <div className={s.rowHead}><b>{item.label}</b><span>{item.status === 'OPEN' && Date.parse(item.expiresAt) <= now ? 'مهلت پاسخ تمام شد' : item.kind === 'DOCUMENT' && item.status === 'CONSUMED' ? 'مدرک بررسی شد' : STATUS[item.status]}</span><time dateTime={item.expiresAt}>تا {(item.kind === 'DOCUMENT' ? DOCUMENT_TIME : READY_TIME).format(Date.parse(item.expiresAt))}</time></div>
      {item.lineLabel && <p className={s.hint}>حساب مربوط به درخواست <bdi>{item.lineLabel}</bdi></p>}
      {item.kind === 'DOCUMENT' && <SecureDocumentRequest item={item} endpoint={endpoint} staff={role === 'staff'}
        active={Date.parse(item.expiresAt) > now && (item.status === 'OPEN' || item.status === 'ANSWERED')}
        disabled={disabled || busy || !loaded} refresh={refreshDocuments} />}
      {item.kind !== 'DOCUMENT' && role === 'customer' && item.status === 'OPEN' && Date.parse(item.expiresAt) > now && <form className={s.form} onSubmit={event => void answer(event, item)}><label><span>{item.kind === 'CODE' ? 'کد یک‌بارمصرف' : item.label}</span><input className="input" dir="ltr" autoComplete="off" type="password" maxLength={500} value={values[item.id] || ''} onChange={event => setValues(current => ({ ...current, [item.id]: event.target.value }))} /></label><button className="btn btn-primary" type="submit" disabled={disabled || busy || !(values[item.id] || '').trim()}>ارسال امن</button></form>}
      {item.kind !== 'DOCUMENT' && role === 'staff' && item.status === 'ANSWERED' && <button className="btn btn-primary" type="button" disabled={disabled || busy} onClick={() => void action(item, 'consume')}>مشاهدهٔ یک‌بارهٔ پاسخ</button>}
      {role === 'staff' && (item.status === 'OPEN' || item.kind === 'DOCUMENT' && item.status === 'ANSWERED') && Date.parse(item.expiresAt) > now && <button className="btn btn-ghost" type="button" disabled={disabled || busy} onClick={() => void action(item, 'cancel')}>لغو درخواست</button>}
      {secret?.id === item.id && secret.orderId === orderId && item.status === 'CONSUMED' && Date.parse(secret.expiresAt) > now && <div className={s.secret} role="status"><code dir="ltr">{secret.value}</code><button type="button" className="btn btn-ghost" onClick={() => setSecret(null)}>پنهان و پاک‌کردن</button><small>پاسخ از مخزن امن پاک شده است. این مقدار را در گفتگو کپی یا ذخیره نکنید.</small></div>}
    </li>)}</ul>}
    {role === 'staff' && <>
      <form className={s.create} onSubmit={create}>
        {(requiresLineSelection || accountLines.length > 0) && <label>
          <span id={lineLabelId}>حساب مربوط به درخواست امن</span>
          <select className="input" value={lineSelection} disabled={createLocked || accountLines.length === 0} required={requiresLineSelection} aria-labelledby={lineLabelId} aria-describedby={lineHintId} onChange={event => setLineSelection(event.target.value)}>
            <option value="">حساب را انتخاب کنید</option>
            {accountLines.map(line => <option key={line.lineId} value={line.lineId}>{line.label}</option>)}
          </select>
          <small id={lineHintId} className={s.hint}>{accountLines.length ? 'پاسخ فقط برای حساب انتخاب‌شده دریافت می‌شود.' : 'حساب فعالی برای دریافت پاسخ امن وجود ندارد.'}</small>
        </label>}
        <label><span>چه چیزی از مشتری لازم است؟</span><input className="input" maxLength={120} value={label} disabled={createLocked} onChange={event => setLabel(event.target.value)} placeholder="مثلاً کد تأیید ورود" /></label>
        <label><span>نوع پاسخ</span><select className="input" value={kind} disabled={createLocked} onChange={event => setKind(event.target.value as SecureRequest['kind'])}><option value="CODE">کد کوتاه و یک‌بارمصرف</option><option value="TEXT">متن محرمانه</option><option value="DOCUMENT">فایل مدرک</option></select></label>
        <button type="submit" className="btn btn-secondary" disabled={createLocked || !label.trim() || (requiresLineSelection && !chosenLine)}>درخواست از مشتری</button>
      </form>
      {pendingCreate && <>
        <p className={s.hint} role="status">نتیجهٔ ثبت قبلی مشخص نیست. همان درخواست را دوباره بفرستید.</p>
        <button ref={retryButton} type="button" className="btn btn-secondary" disabled={disabled || busy || !loaded} onClick={() => void sendCreate(pendingCreate)}>ارسال دوبارهٔ همان درخواست</button>
      </>}
    </>}
    {role === 'customer' && requests.some(item => item.status === 'OPEN' && Date.parse(item.expiresAt) > now) && <p className={s.hint}>این درخواست زمان‌دار است. پاسخ را فقط در همین فرم امن وارد کنید.</p>}
  </section>
}
