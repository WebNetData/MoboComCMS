'use client'

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { CONSULTATION_TOPICS, type ConsultationInboxView, type ConsultationView, type OrderConsultationsView } from '@/modules/store/domain/consultations'
import styles from './OrderConsultations.module.css'

type Attempt = { body: string; success: string }
type Read<T> = { kind: 'loading' } | { kind: 'ready'; data: T } | { kind: 'hidden' } | { kind: 'failed'; message: string }

export const MAX_CONSULTATION_TEXT = 2000

const statuses: Record<ConsultationView['status'], string> = {
  REQUESTED: 'در انتظار پاسخ', ANSWERED: 'پاسخ داده شد', DECLINED: 'پذیرفته نشد',
  CANCELLED: 'لغو شد', EXPIRED: 'مهلت پاسخ پایان یافت', OBSOLETE: 'دیگر قابل پیگیری نیست',
}
const dateFormat = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })
const readError = 'دریافت مشاوره‌ها ممکن نشد'

function showDate(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? <time dateTime={value}>{dateFormat.format(date)}</time> : 'زمان نامشخص'
}

function errorText(body: unknown, fallback: string) {
  return body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' && body.error ? body.error : fallback
}

export function isInboxView(body: unknown): body is ConsultationInboxView {
  return !!body && typeof body === 'object' && 'version' in body && body.version === 1
    && 'consultations' in body && Array.isArray(body.consultations)
}

function isOrderView(body: unknown): body is OrderConsultationsView {
  return isInboxView(body) && 'canRequest' in body && typeof body.canRequest === 'boolean'
    && 'candidates' in body && Array.isArray(body.candidates)
}

export function useConsultations<T>(endpoint: string, isView: (body: unknown) => body is T) {
  const [read, setRead] = useState<Read<T>>({ kind: 'loading' })
  const [retry, setRetry] = useState<Attempt | null>(null)
  const [writing, setWriting] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(null)
  const readController = useRef<AbortController | null>(null)
  const writeController = useRef<AbortController | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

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
      setRead(response.ok && isView(body) ? { kind: 'ready', data: body } : { kind: 'failed', message: errorText(body, readError) })
    } catch {
      if (!controller.signal.aborted) setRead({ kind: 'failed', message: readError })
    } finally {
      if (readController.current === controller) readController.current = null
    }
  }, [endpoint, isView])

  useEffect(() => { void load() }, [load])
  useLayoutEffect(() => () => { readController.current?.abort(); writeController.current?.abort() }, [])

  const ready = read.kind === 'ready'
  const data = ready ? read.data : undefined
  const refreshDisabled = writing || read.kind === 'loading'

  function refresh() {
    if (refreshDisabled || readController.current || writeController.current) return
    setFeedback(null)
    setRead({ kind: 'loading' })
    void load()
  }

  async function send(attempt: Attempt) {
    if (writeController.current || readController.current || !ready) return
    const controller = new AbortController()
    writeController.current = controller
    heading.current?.focus({ preventScroll: true })
    setWriting(true)
    setFeedback(null)
    let updated: T | undefined
    try {
      const response = await fetch(endpoint, {
        method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: attempt.body, signal: controller.signal,
      })
      const body: unknown = await response.json().catch(() => null)
      if (controller.signal.aborted) return
      if (response.ok && isView(body)) updated = body
      else if (response.status >= 400 && response.status < 500 && ![408, 425, 429].includes(response.status)) {
        setRetry(null)
        setFeedback({ kind: 'error', message: errorText(body, 'تغییر ثبت نشد. وضعیت مشاوره را دوباره بررسی کنید.') })
        setRead({ kind: 'loading' })
        void load()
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
    setFeedback({ kind: 'success', message: attempt.success })
    setRead({ kind: 'ready', data: updated })
  }

  function submit(command: object, success: string) {
    if (!retry) void send({ body: JSON.stringify(command), success })
  }

  return { read, data, heading, writing, feedback, retry, refresh, submit, refreshDisabled,
    controls: ready && !retry && !writing, resend: () => { if (retry) void send(retry) } }
}

export function ConsultationPanel<T>({ panel, id, title, children }: {
  panel: ReturnType<typeof useConsultations<T>>; id: string; title: string; children: ReactNode
}) {
  const { read, heading, writing, feedback, retry, refresh, refreshDisabled, resend } = panel
  if (read.kind === 'hidden') return null
  return <section className={styles.panel} dir="rtl" aria-labelledby={id}>
    <header className={styles.line}>
      <h2 id={id} ref={heading} tabIndex={-1}>{title}</h2>
      <button type="button" className="btn btn-secondary" aria-disabled={refreshDisabled} onClick={refresh}>تازه‌سازی مشاوره‌ها</button>
    </header>
    {read.kind === 'loading' && <p role="status">در حال دریافت مشاوره‌ها…</p>}
    {read.kind === 'failed' && <p className={styles.error} role="alert">{read.message}</p>}
    {writing && <p role="status">در حال ثبت…</p>}
    {feedback && <p className={feedback.kind === 'error' ? styles.error : undefined} role={feedback.kind === 'error' ? 'alert' : 'status'}>{feedback.message}</p>}
    {retry && !writing && <div className={styles.surface}>
      <p role="alert">نتیجهٔ ثبت قبلی مشخص نیست. برای بررسی نتیجه، همان درخواست را دوباره بفرستید.</p>
      {read.kind === 'ready' && <button className="btn btn-secondary" type="button" onClick={resend}>ارسال دوبارهٔ همان درخواست</button>}
    </div>}
    {children}
  </section>
}

export function ConsultationRecord({ row, showConsultant }: { row: ConsultationView; showConsultant: boolean }) {
  return <>
    <div className={styles.line}><strong>{CONSULTATION_TOPICS[row.topic]}</strong><span className={styles.meta}>{statuses[row.status]}</span></div>
    {showConsultant && <p className={styles.meta}>مشاور <bdi>{row.consultantName}</bdi></p>}
    <p className={styles.message}>{row.question}</p>
    {row.answer !== null && <div className={styles.reply}><strong>پاسخ مشاور</strong><p className={styles.message}>{row.answer}</p></div>}
    <p className={styles.meta}>ثبت {showDate(row.createdAt)}
      {row.status === 'REQUESTED' && <> · مهلت پاسخ {showDate(row.expiresAt)} به وقت تهران</>}
      {row.decidedAt && <> · ثبت نتیجه {showDate(row.decidedAt)}</>}
    </p>
  </>
}

export function ConsultationHistory({ rows, showConsultant }: { rows: ConsultationView[]; showConsultant: boolean }) {
  if (rows.length === 0) return null
  return <details className={styles.history}>
    <summary>سابقهٔ مشاوره‌ها ({rows.length.toLocaleString('fa-IR')})</summary>
    <ul className={styles.historyRows} tabIndex={0} aria-label="سابقهٔ مشاوره‌ها">
      {rows.map(row => <li key={row.id}><ConsultationRecord row={row} showConsultant={showConsultant} /></li>)}
    </ul>
  </details>
}

export function ConsultationText({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId()
  return <div className={styles.field}>
    <label htmlFor={id}>{label}</label>
    <textarea id={id} aria-describedby={`${id}-hint`} className="input" dir="auto" value={value} onChange={event => onChange(event.target.value)} rows={4} maxLength={MAX_CONSULTATION_TEXT} required />
    <span id={`${id}-hint`} className={styles.meta}>حداکثر ۲۰۰۰ نویسه. فقط متن وارد کنید و اطلاعات مشتری، رمز یا کد ورود را ننویسید.</span>
  </div>
}

function RequestComposer({ candidates, submit }: { candidates: OrderConsultationsView['candidates']; submit: (command: object, success: string) => void }) {
  const [topic, setTopic] = useState('')
  const [consultant, setConsultant] = useState('')
  const [question, setQuestion] = useState('')
  const [preview, setPreview] = useState<{ topic: keyof typeof CONSULTATION_TOPICS; consultantId: number; consultantName: string; question: string } | null>(null)
  const previewHeading = useRef<HTMLHeadingElement>(null)
  const disclosure = useRef<HTMLElement>(null)
  useEffect(() => { if (preview) previewHeading.current?.focus() }, [preview])

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const selected = candidates.find(row => String(row.id) === consultant)
    const text = question.trim()
    if (!selected || !Object.hasOwn(CONSULTATION_TOPICS, topic) || !text || text.length > MAX_CONSULTATION_TEXT) return
    setPreview({ topic: topic as keyof typeof CONSULTATION_TOPICS, consultantId: selected.id, consultantName: selected.name, question: text })
  }

  return <details className={styles.disclosure}>
    <summary ref={disclosure}>درخواست مشاورهٔ تازه</summary>
    {preview ? <div className={styles.surface}>
      <h3 ref={previewHeading} tabIndex={-1}>پیش‌نمایش پرسش</h3>
      <p>{CONSULTATION_TOPICS[preview.topic]} برای <bdi>{preview.consultantName}</bdi></p>
      <p className={styles.message} dir="auto">{preview.question}</p>
      <div className={styles.actions}>
        <button className="btn btn-primary" type="button" onClick={() => {
          const { topic, consultantId, question } = preview
          submit({ action: 'REQUEST', topic, consultantId, question, requestKey: crypto.randomUUID() }, 'درخواست مشاوره ارسال شد.')
        }}>ارسال درخواست مشاوره</button>
        <button className="btn btn-secondary" type="button" onClick={() => { setPreview(null); disclosure.current?.focus() }}>ویرایش پرسش</button>
      </div>
    </div> : <form className={styles.form} onSubmit={review}>
      <p className={styles.meta}>فقط موضوع و متن پرسش برای مشاور فرستاده می‌شود.</p>
      <label className={styles.field}>موضوع مشاوره<select className="input" value={topic} onChange={event => setTopic(event.target.value)} required>
        <option value="">موضوع را انتخاب کنید</option>
        {Object.entries(CONSULTATION_TOPICS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label className={styles.field}>مشاور<select className="input" value={consultant} onChange={event => setConsultant(event.target.value)} required>
        <option value="">مشاور را انتخاب کنید</option>
        {candidates.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select></label>
      <ConsultationText label="پرسش مشاوره" value={question} onChange={setQuestion} />
      <button className="btn btn-secondary" type="submit" disabled={!question.trim()}>پیش‌نمایش پرسش</button>
    </form>}
  </details>
}

export default function OrderConsultations({ orderId }: { orderId: number }) {
  return <OrderPanel key={orderId} orderId={orderId} />
}

function OrderPanel({ orderId }: { orderId: number }) {
  const panel = useConsultations(`/api/admin/store/orders/${orderId}/consultations`, isOrderView)
  const rows = panel.data?.consultations ?? []
  const pending = rows.filter(row => row.status === 'REQUESTED')
  return <ConsultationPanel panel={panel} id={`order-consultations-${orderId}`} title="مشاورهٔ داخلی سفارش">
    {panel.data && rows.length === 0 && <p className={styles.meta}>مشاوره‌ای برای این سفارش ثبت نشده است</p>}
    {pending.map(row => <div key={row.id} className={styles.surface}>
      <ConsultationRecord row={row} showConsultant />
      {panel.controls && row.canCancel && <button className="btn btn-secondary" type="button" onClick={() => panel.submit({ action: 'CANCEL', id: row.id, version: row.version }, 'درخواست مشاوره لغو شد.')}>لغو درخواست مشاوره</button>}
    </div>)}
    {panel.controls && panel.data?.canRequest && panel.data.candidates.length > 0 && <RequestComposer candidates={panel.data.candidates} submit={panel.submit} />}
    {panel.data && !panel.retry && !panel.writing && (!panel.data.canRequest || panel.data.candidates.length === 0)
      && <p className={styles.meta}>در حال حاضر امکان ثبت مشاورهٔ تازه وجود ندارد</p>}
    <ConsultationHistory rows={rows.filter(row => row.status !== 'REQUESTED')} showConsultant />
  </ConsultationPanel>
}
