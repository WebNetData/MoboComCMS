'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { OrderFollowupLinksView } from '@/modules/store/domain/followup-links'
import styles from './OrderFollowupLinks.module.css'

type Props = { orderId: number; onChanged?: () => void }
type Attempt = { ticketId: number; body: string }
type ReadState =
  | { kind: 'loading'; data?: OrderFollowupLinksView }
  | { kind: 'hidden' }
  | { kind: 'failed'; message: string }
  | { kind: 'ready'; data: OrderFollowupLinksView }

const ticketStatuses: Record<string, string> = {
  OPEN: 'در انتظار پاسخ کارشناس',
  PENDING: 'پاسخ داده شده',
  CLOSED: 'بسته',
}
const formatNumber = new Intl.NumberFormat('fa-IR', { useGrouping: false })
const formatDate = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })
const readError = 'دریافت پیگیری‌های سفارش ممکن نشد'
const writeError = 'پیوند ثبت نشد. وضعیت درخواست را دوباره بررسی کنید.'

function showDate(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? <time dateTime={value}>{formatDate.format(date)}</time> : 'زمان نامشخص'
}

function isView(body: unknown): body is OrderFollowupLinksView {
  if (!body || typeof body !== 'object') return false
  const view = body as Partial<OrderFollowupLinksView>
  return view.version === 1 && typeof view.asOf === 'string' && typeof view.canLink === 'boolean'
    && (view.primaryTicketId === null || typeof view.primaryTicketId === 'number')
    && Array.isArray(view.candidates) && view.candidates.every(row => row && typeof row.id === 'number'
      && typeof row.createdAt === 'string' && typeof row.updatedAt === 'string' && typeof row.status === 'string')
    && Array.isArray(view.links) && view.links.every(row => row && typeof row.id === 'number' && typeof row.linkedAt === 'string')
}

function errorMessage(body: unknown, fallback: string) {
  return body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' && body.error
    ? body.error : fallback
}

export default function OrderFollowupLinks(props: Props) {
  return <FollowupPanel key={props.orderId} {...props} />
}

function FollowupPanel({ orderId, onChanged }: Props) {
  const endpoint = `/api/admin/store/orders/${orderId}/followup-links`
  const headingId = `order-followup-links-${orderId}`
  const [read, setRead] = useState<ReadState>({ kind: 'loading' })
  const [selectedId, setSelectedId] = useState('')
  const [pending, setPending] = useState<Attempt | null>(null)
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
      if (response.status === 404) {
        setRead({ kind: 'hidden' })
        return
      }
      const body: unknown = await response.json().catch(() => null)
      if (controller.signal.aborted) return
      setRead(response.ok && isView(body)
        ? { kind: 'ready', data: body }
        : { kind: 'failed', message: errorMessage(body, readError) })
    } catch {
      if (!controller.signal.aborted) setRead({ kind: 'failed', message: readError })
    } finally {
      if (readController.current === controller) readController.current = null
    }
  }, [endpoint])

  useEffect(() => {
    void load()
  }, [load])

  useLayoutEffect(() => () => {
    readController.current?.abort()
    writeController.current?.abort()
  }, [])

  function refresh(data?: OrderFollowupLinksView) {
    setSelectedId('')
    setRead({ kind: 'loading', data })
    void load()
  }

  async function send(attempt: Attempt) {
    if (writeController.current || readController.current || read.kind !== 'ready') return
    const controller = new AbortController()
    writeController.current = controller
    heading.current?.focus({ preventScroll: true })
    setWriting(true)
    setFeedback(null)
    let updated: OrderFollowupLinksView | undefined
    try {
      const response = await fetch(endpoint, {
        method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
        body: attempt.body, signal: controller.signal,
      })
      const body: unknown = await response.json().catch(() => null)
      if (controller.signal.aborted) return
      if (response.ok && isView(body)) {
        updated = body
      } else if (response.status >= 400 && response.status < 500 && ![408, 425, 429].includes(response.status)) {
        setPending(null)
        setFeedback({ kind: 'error', message: errorMessage(body, writeError) })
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
    if (!updated) {
      setPending(attempt)
      return
    }
    setPending(null)
    setFeedback({ kind: 'success', message: 'درخواست به گفت‌وگوی اصلی سفارش پیوند خورد.' })
    refresh(updated)
    onChanged?.()
  }

  if (read.kind === 'hidden') return null

  const data = read.kind === 'ready' || read.kind === 'loading' ? read.data : undefined
  const selected = read.kind === 'ready' && !pending && data?.canLink
    ? data.candidates.find(row => String(row.id) === selectedId) : undefined
  const refreshDisabled = writing || read.kind === 'loading'

  function confirm() {
    if (!selected || pending || writeController.current) return
    const body = JSON.stringify({ action: 'LINK', ticketId: selected.id, updatedAt: selected.updatedAt, requestKey: crypto.randomUUID() })
    void send({ ticketId: selected.id, body })
  }

  return <section className={`sa-card ${styles.panel}`} dir="rtl" aria-labelledby={headingId}>
    <header className={`sa-card-head ${styles.header}`}>
      <h2 id={headingId} ref={heading} tabIndex={-1}>پیوند پیگیری‌های تکراری</h2>
      <button type="button" className={`btn btn-secondary ${styles.control}`} aria-disabled={refreshDisabled} onClick={() => {
        if (refreshDisabled || readController.current || writeController.current) return
        setFeedback(null)
        refresh(data)
      }}>تازه‌سازی پیگیری‌ها</button>
    </header>

    {read.kind === 'loading' && <p className={styles.meta} role="status">در حال دریافت پیگیری‌های سفارش…</p>}
    {read.kind === 'failed' && <p className="sa-notice is-error" role="alert">{read.message}</p>}
    {writing && <p className={styles.meta} role="status">در حال ثبت پیوند…</p>}
    {feedback?.kind === 'error' && <p className="sa-notice is-error" role="alert">{feedback.message}</p>}
    {feedback?.kind === 'success' && <p className="sa-notice is-ok" role="status">{feedback.message}</p>}

    {data?.primaryTicketId != null && <p>گفت‌وگوی اصلی سفارش <bdi>{formatNumber.format(data.primaryTicketId)}</bdi></p>}
    {read.kind === 'ready' && pending && !writing && <div className={styles.review}>
      <p role="alert">نتیجهٔ پیوند درخواست <bdi>{formatNumber.format(pending.ticketId)}</bdi> مشخص نیست. برای بررسی نتیجه، همان درخواست را دوباره بفرستید.</p>
      <button type="button" className={`btn btn-secondary ${styles.control}`} onClick={() => void send(pending)}>ارسال دوبارهٔ همان درخواست</button>
    </div>}
    {read.kind === 'ready' && !pending && !read.data.canLink && <p className={styles.meta}>{read.data.links.length === 20
      ? 'ظرفیت پیوندهای این سفارش تکمیل شده است'
      : 'برای پیوند، دسترسی رسیدگی به سفارش و دسترسی رسیدگی به درخواست در پشتیبانی لازم است.'}</p>}
    {read.kind === 'ready' && !pending && read.data.canLink && (read.data.candidates.length === 0
      ? <p className={styles.meta}>درخواستی برای پیوند به این سفارش پیدا نشد</p>
      : <label className={styles.field}>
        درخواست تکراری همین سفارش
        <select className={`input ${styles.control}`} value={selectedId} disabled={writing} onChange={event => {
          setSelectedId(event.target.value)
          setFeedback(null)
        }}>
          <option value="">یک درخواست برای بررسی انتخاب کنید</option>
          {read.data.candidates.map(item => <option key={item.id} value={item.id}>
            درخواست {formatNumber.format(item.id)}
          </option>)}
        </select>
      </label>)}
    {selected && <div className={styles.review}>
      <h3>بررسی درخواست <bdi>{formatNumber.format(selected.id)}</bdi></h3>
      <dl className={styles.facts}>
        <div><dt>وضعیت</dt><dd>{ticketStatuses[selected.status] || 'وضعیت نامشخص'}</dd></div>
        <div><dt>زمان ایجاد</dt><dd>{showDate(selected.createdAt)}</dd></div>
        <div><dt>آخرین تغییر</dt><dd>{showDate(selected.updatedAt)}</dd></div>
      </dl>
      <p id={`${headingId}-effects`}>با ثبت پیوند، این درخواست برای پاسخ‌های بعدی بسته می‌شود. پیام‌های عمومی، یادداشت‌های خصوصی و فایل‌ها بدون کپی در همان درخواست حفظ می‌شوند. ادامهٔ ارتباط در گفت‌وگوی اصلی سفارش انجام می‌شود.</p>
      <button type="button" className={`btn btn-primary ${styles.control}`} aria-describedby={`${headingId}-effects`} disabled={writing} onClick={confirm}>پیوند و بستن درخواست تکراری</button>
    </div>}

    {data && (data.links.length > 0 ? <details className={styles.history}>
      <summary>سابقهٔ پیوندها ({formatNumber.format(data.links.length)})</summary>
      <ul className={styles.historyRows} tabIndex={0} aria-label="درخواست‌های پیوندخورده">
        {data.links.map(link => <li key={link.id}>
          <strong>درخواست <bdi>{formatNumber.format(link.id)}</bdi></strong>
          <span className={styles.meta}>زمان پیوند {showDate(link.linkedAt)}</span>
        </li>)}
      </ul>
    </details> : <p className={styles.meta}>هنوز درخواستی پیوند نخورده است</p>)}
  </section>
}
