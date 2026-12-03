'use client'

import Link from '@/components/AppLink'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { ESCALATION_KINDS, ESCALATION_REASONS, ESCALATION_RESOLUTIONS, type EscalationView, type OrderEscalationsView } from '@/modules/store/domain/escalations'
import styles from './OrderEscalations.module.css'

type Props = { orderId: number; role: 'customer' | 'manager'; onChanged?: () => void }
type RequestIdentity = Pick<EscalationView, 'id' | 'version'>
type Command = { action: 'REQUEST'; kind: EscalationView['kind']; reason: EscalationView['reason']; requestKey: string }
  | ({ action: 'CANCEL' } & RequestIdentity)
  | ({ action: 'RESOLVE'; resolution: 'KEEP_SPECIALIST' | 'ALREADY_HANDLED' } & RequestIdentity)
  | ({ action: 'REJECT'; resolution: 'NO_CHANGE_NEEDED' | 'CONTACT_IN_THREAD' } & RequestIdentity)
  | ({ action: 'REASSIGN'; targetExpertId: number; expectedAssigneeId: number | null; expectedWorkVersion: number | null } & RequestIdentity)
type ReadState = { kind: 'loading'; data?: OrderEscalationsView } | { kind: 'hidden' }
  | { kind: 'failed'; message: string } | { kind: 'ready'; data: OrderEscalationsView; receivedAt: number }

const statuses: Record<EscalationView['status'], string> = {
  REQUESTED: 'در انتظار بررسی مدیر', RESOLVED: 'بررسی شد', REASSIGNED: 'کارشناس تغییر کرد',
  REJECTED: 'درخواست پذیرفته نشد', CANCELLED: 'درخواست لغو شد', EXPIRED: 'مهلت بررسی پایان یافته',
}
const successMessages: Record<Command['action'], string> = {
  REQUEST: 'درخواست برای بررسی مدیر ثبت شد.', CANCEL: 'درخواست لغو شد.', RESOLVE: 'نتیجهٔ بررسی ثبت شد.',
  REJECT: 'نپذیرفتن درخواست ثبت شد.', REASSIGN: 'سفارش به کارشناس انتخاب‌شده سپرده شد.',
}
const dateFormat = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })
const idFormat = new Intl.NumberFormat('fa-IR', { useGrouping: false })
const readError = 'دریافت درخواست‌های بررسی سفارش ممکن نشد'

function showDate(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? <time dateTime={value}>{dateFormat.format(date)}</time> : 'زمان نامشخص'
}

function isView(body: unknown): body is OrderEscalationsView {
  if (!body || typeof body !== 'object') return false
  const view = body as Partial<OrderEscalationsView>
  return view.version === 1 && typeof view.asOf === 'string' && typeof view.canRequest === 'boolean'
    && typeof view.canDecide === 'boolean' && typeof view.canReassign === 'boolean'
    && Array.isArray(view.requests) && Array.isArray(view.candidates)
    && (view.current === null || !!view.current && (view.current.assigneeId === null || typeof view.current.assigneeId === 'number')
      && (view.current.workVersion === null || typeof view.current.workVersion === 'number'))
}

function errorText(body: unknown, fallback: string) {
  return body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' && body.error ? body.error : fallback
}

function RequestSummary({ row, expired }: { row: EscalationView; expired?: boolean }) {
  return <>
    <div className={styles.rowTitle}><strong>{ESCALATION_KINDS[row.kind]}</strong><span>{statuses[expired ? 'EXPIRED' : row.status]}</span></div>
    <p>{ESCALATION_REASONS[row.reason]}</p>
    {row.resolution && <p>{ESCALATION_RESOLUTIONS[row.resolution]}</p>}
    <p className={styles.meta}>ثبت {showDate(row.createdAt)}
      {row.status === 'REQUESTED' && !expired && <> · مهلت بررسی تا {showDate(row.expiresAt)} به وقت تهران</>}
      {row.decidedAt && <> · ثبت نتیجه {showDate(row.decidedAt)}</>}
    </p>
  </>
}

function CustomerRequest({ submit }: { submit: (command: Command) => void }) {
  const [kind, setKind] = useState('')
  const [reason, setReason] = useState('')
  function request(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!Object.hasOwn(ESCALATION_KINDS, kind) || !Object.hasOwn(ESCALATION_REASONS, reason)) return
    submit({ action: 'REQUEST', kind: kind as EscalationView['kind'], reason: reason as EscalationView['reason'], requestKey: crypto.randomUUID() })
  }
  return <form className={styles.form} onSubmit={request}>
    <div className={styles.fields}>
      <label>نوع درخواست<select className="input" value={kind} onChange={event => setKind(event.target.value)} required>
        <option value="">نوع درخواست را انتخاب کنید</option>
        {Object.entries(ESCALATION_KINDS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>دلیل درخواست<select className="input" value={reason} onChange={event => setReason(event.target.value)} required>
        <option value="">دلیل درخواست را انتخاب کنید</option>
        {Object.entries(ESCALATION_REASONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    </div>
    <button className="btn btn-primary" type="submit">ثبت درخواست بررسی</button>
  </form>
}

function ManagerDecision({ row, view, submit, effectsId }: { row: EscalationView; view: OrderEscalationsView; submit: (command: Command) => void; effectsId: string }) {
  const [action, setAction] = useState('')
  const [choice, setChoice] = useState('')
  const canReassign = view.canReassign && !!view.current && view.candidates.length > 0
  const candidate = action === 'REASSIGN' ? view.candidates.find(item => String(item.id) === choice) : undefined
  function decide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const identity = { id: row.id, version: row.version }
    if (action === 'RESOLVE' && (choice === 'KEEP_SPECIALIST' || choice === 'ALREADY_HANDLED')) submit({ action, ...identity, resolution: choice })
    if (action === 'REJECT' && (choice === 'NO_CHANGE_NEEDED' || choice === 'CONTACT_IN_THREAD')) submit({ action, ...identity, resolution: choice })
    if (action === 'REASSIGN' && canReassign && candidate && view.current) {
      submit({ action, ...identity, targetExpertId: candidate.id, expectedAssigneeId: view.current.assigneeId, expectedWorkVersion: view.current.workVersion })
    }
  }
  const resolutions = action === 'RESOLVE' ? ['KEEP_SPECIALIST', 'ALREADY_HANDLED'] as const : ['NO_CHANGE_NEEDED', 'CONTACT_IN_THREAD'] as const
  return <form className={styles.form} onSubmit={decide}>
    <div className={styles.fields}>
      <label>تصمیم مدیر<select className="input" value={action} onChange={event => { setAction(event.target.value); setChoice('') }} required>
        <option value="">تصمیم را انتخاب کنید</option>
        <option value="RESOLVE">ثبت نتیجهٔ بررسی</option>
        <option value="REJECT">نپذیرفتن درخواست</option>
        {canReassign && <option value="REASSIGN">تغییر کارشناس</option>}
      </select></label>
      {(action === 'RESOLVE' || action === 'REJECT') && <label>نتیجه<select className="input" value={choice} onChange={event => setChoice(event.target.value)} required>
        <option value="">نتیجه را انتخاب کنید</option>
        {resolutions.map(value => <option key={value} value={value} disabled={value === 'KEEP_SPECIALIST' && (!view.canReassign || view.current?.assigneeId == null)}>{ESCALATION_RESOLUTIONS[value]}</option>)}
      </select></label>}
      {action === 'REASSIGN' && canReassign && <label>کارشناس جایگزین<select className="input" value={choice} onChange={event => setChoice(event.target.value)} required>
        <option value="">کارشناس را انتخاب کنید</option>
        {view.candidates.map(item => <option key={item.id} value={item.id}>{item.name} ({idFormat.format(item.id)})</option>)}
      </select></label>}
    </div>
    {!canReassign && <p className={styles.meta}>در حال حاضر امکان واگذاری به کارشناس دیگری وجود ندارد</p>}
    {candidate && <div id={effectsId} className={styles.review}>
      <p>سفارش به <strong><bdi>{candidate.name}</bdi></strong> سپرده می‌شود. پاسخ‌های موقت درخواست‌های امن کارشناس قبلی دیگر قابل دریافت نیستند و کارشناس جدید باید درخواست امن تازه‌ای ثبت کند. مرحله، وضعیت توقف و ضمانت سفارش حفظ می‌شوند.</p>
    </div>}
    {action && <button className="btn btn-primary" type="submit" disabled={!choice} aria-describedby={candidate ? effectsId : undefined}>
      {action === 'REASSIGN' ? 'تأیید و واگذاری به کارشناس جدید' : action === 'REJECT' ? 'تأیید نپذیرفتن درخواست' : 'ثبت نتیجهٔ بررسی'}
    </button>}
  </form>
}

export default function OrderEscalations(props: Props) {
  return <EscalationPanel key={`${props.role}-${props.orderId}`} {...props} />
}

function EscalationPanel({ orderId, role, onChanged }: Props) {
  const endpoint = `/api/${role === 'manager' ? 'admin/' : ''}store/orders/${orderId}/escalations`
  const headingId = `order-escalations-${role}-${orderId}`
  const [read, setRead] = useState<ReadState>({ kind: 'loading' })
  const [retry, setRetry] = useState<{ action: Command['action']; body: string } | null>(null)
  const [writing, setWriting] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(null)
  const [expiredKey, setExpiredKey] = useState('')
  const readController = useRef<AbortController | null>(null)
  const writeController = useRef<AbortController | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  const data = read.kind === 'ready' || read.kind === 'loading' ? read.data : undefined
  const requested = data?.requests.find(row => row.status === 'REQUESTED')
  const requestKey = requested ? `${requested.id}-${requested.version}` : ''
  const expiresIn = Date.parse(requested?.expiresAt ?? '') - Date.parse(data?.asOf ?? '')
  const receivedAt = read.kind === 'ready' ? read.receivedAt : undefined
  const active = requestKey !== expiredKey && expiresIn > 0 ? requested : undefined

  useEffect(() => {
    if (!requestKey || receivedAt === undefined || !Number.isFinite(expiresIn)) return
    const timer = window.setTimeout(() => setExpiredKey(requestKey), Math.max(0, expiresIn - (performance.now() - receivedAt)))
    return () => window.clearTimeout(timer)
  }, [requestKey, expiresIn, receivedAt])

  const load = useCallback(async () => {
    readController.current?.abort()
    const controller = new AbortController()
    readController.current = controller
    try {
      const response = await fetch(endpoint, { cache: 'no-store', signal: controller.signal })
      if (controller.signal.aborted) return
      if (response.status === 404) { setRead({ kind: 'hidden' }); return }
      const body: unknown = await response.json().catch(() => null)
      if (controller.signal.aborted) return
      setRead(response.ok && isView(body)
        ? { kind: 'ready', data: body, receivedAt: performance.now() }
        : { kind: 'failed', message: errorText(body, readError) })
    } catch {
      if (!controller.signal.aborted) setRead({ kind: 'failed', message: readError })
    } finally {
      if (readController.current === controller) readController.current = null
    }
  }, [endpoint])

  useEffect(() => { void load() }, [load])
  useLayoutEffect(() => () => { readController.current?.abort(); writeController.current?.abort() }, [])

  function refresh(snapshot?: OrderEscalationsView) {
    setRead({ kind: 'loading', data: snapshot })
    void load()
  }

  async function send(attempt: NonNullable<typeof retry>) {
    if (writeController.current || readController.current || read.kind !== 'ready') return
    const controller = new AbortController()
    writeController.current = controller
    heading.current?.focus({ preventScroll: true })
    setWriting(true)
    setFeedback(null)
    let updated: OrderEscalationsView | undefined
    try {
      const response = await fetch(endpoint, {
        method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: attempt.body, signal: controller.signal,
      })
      const body: unknown = await response.json().catch(() => null)
      if (controller.signal.aborted) return
      if (response.ok && isView(body)) updated = body
      else if (response.status >= 400 && response.status < 500 && ![408, 425, 429].includes(response.status)) {
        setRetry(null)
        setFeedback({ kind: 'error', message: errorText(body, 'تغییر ثبت نشد. وضعیت درخواست را دوباره بررسی کنید.') })
        refresh()
        return
      }
    } catch {
      // The write may have committed even when its response was lost.
    } finally {
      if (writeController.current === controller) writeController.current = null
      if (!controller.signal.aborted) setWriting(false)
    }
    if (controller.signal.aborted) return
    if (!updated) { setRetry(attempt); return }
    setRetry(null)
    setFeedback({ kind: 'success', message: successMessages[attempt.action] })
    refresh(updated)
    onChanged?.()
  }

  function submit(command: Command) {
    if (retry || read.kind !== 'ready' || writeController.current) return
    if (command.action !== 'REQUEST' && (!active || expiresIn <= performance.now() - read.receivedAt)) {
      setExpiredKey(requestKey)
      refresh(data)
      return
    }
    void send({ action: command.action, body: JSON.stringify(command) })
  }

  if (read.kind === 'hidden' || role === 'customer' && read.kind === 'ready' && !read.data.canRequest && read.data.requests.length === 0) return null
  const controls = read.kind === 'ready' && !writing && !retry
  const history = data?.requests.filter(row => row.id !== active?.id) ?? []
  const refreshDisabled = writing || read.kind === 'loading'

  return <section className={styles.panel} dir="rtl" aria-labelledby={headingId}>
    <header className={styles.header}>
      <h2 id={headingId} ref={heading} tabIndex={-1}>درخواست بررسی سفارش</h2>
      <div className={styles.headerActions}>
        {role === 'manager' && <Link className="btn btn-ghost" href="/admin/store/orders?work=escalations">صف درخواست‌های بررسی</Link>}
        <button className="btn btn-secondary" type="button" aria-disabled={refreshDisabled} onClick={() => {
          if (refreshDisabled || readController.current || writeController.current) return
          setFeedback(null)
          refresh(data)
        }}>تازه‌سازی درخواست‌ها</button>
      </div>
    </header>
    {role === 'customer' && <p className={styles.meta}>با ثبت درخواست، مدیر وضعیت سفارش را بررسی می‌کند. ثبت درخواست وضعیت فعلی رسیدگی را تغییر نمی‌دهد. تغییر کارشناس به تصمیم مدیر بستگی دارد.</p>}
    {read.kind === 'loading' && <p role="status">در حال دریافت درخواست‌ها…</p>}
    {read.kind === 'failed' && <p className={styles.error} role="alert">{read.message}</p>}
    {writing && <p role="status">در حال ثبت…</p>}
    {feedback && <p className={feedback.kind === 'error' ? styles.error : undefined} role={feedback.kind === 'error' ? 'alert' : 'status'}>{feedback.message}</p>}
    {read.kind === 'ready' && retry && !writing && <div className={styles.review}>
      <p role="alert">نتیجهٔ ثبت قبلی مشخص نیست. برای بررسی نتیجه، همان درخواست را دوباره بفرستید.</p>
      <button className="btn btn-secondary" type="button" onClick={() => void send(retry)}>ارسال دوبارهٔ همان درخواست</button>
    </div>}

    {active && <div className={styles.active}>
      <RequestSummary row={active} />
      {controls && role === 'customer' && <button className="btn btn-secondary" type="button" onClick={() => submit({ action: 'CANCEL', id: active.id, version: active.version })}>لغو درخواست بررسی</button>}
      {controls && role === 'manager' && data?.canDecide && <ManagerDecision row={active} view={data} submit={submit} effectsId={`${headingId}-effects`} />}
      {controls && role === 'manager' && !data?.canDecide && <p className={styles.meta}>این درخواست در حال حاضر فقط برای مشاهده در دسترس است</p>}
    </div>}
    {controls && !active && role === 'customer' && (data?.canRequest
      ? <details className={styles.newRequest}><summary>درخواست بررسی مدیر یا تغییر کارشناس</summary><CustomerRequest submit={submit} /></details> : <p className={styles.meta}>در حال حاضر امکان ثبت درخواست تازه برای این سفارش وجود ندارد</p>)}
    {read.kind === 'ready' && !active && history.length === 0 && <p className={styles.meta}>درخواستی برای بررسی این سفارش ثبت نشده است</p>}

    {history.length > 0 && <details className={styles.history}>
      <summary>سابقهٔ بررسی‌ها ({idFormat.format(history.length)})</summary>
      <ul className={styles.historyRows} tabIndex={0} aria-label="سابقهٔ درخواست‌های بررسی سفارش">
        {history.map(row => <li key={row.id}><RequestSummary row={row} expired={row.status === 'REQUESTED'} /></li>)}
      </ul>
    </details>}
  </section>
}
