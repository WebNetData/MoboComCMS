'use client'

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useParams } from 'next/navigation'
import type { OrderConversationDelivery } from '@/modules/store/domain/order-conversation'
import { EXPERT_TICKET_SECURITY, type ExpertOrderTicket as Ticket } from '@/modules/support/domain/expert-order-ticket'
import { TicketAttachmentList, TicketAttachmentPicker, ticketFormBody, type TicketAttachmentView } from '@/components/TicketAttachments'
import DeliveryDetailsEditor, { EMPTY_DELIVERY, draftFromTemplate, type DeliveryDraft } from '@/components/admin/store/DeliveryDetailsEditor'
import type { ProductDeliveryTemplate } from '@/modules/store/domain/delivery-details'
import DeliveredDetails from '@/components/store/DeliveredDetails'
import SecureRequests from '@/components/store/order-conversation/SecureRequests'
import s from './ExpertOrderTicket.module.css'
import MessageReceipt from './MessageReceipt'
import { useMessageViews } from './useMessageViews'
import OrderReplyDraftPicker from './OrderReplyDraftPicker'
import type { OrderReplyContext } from '@/modules/support/domain/reply-drafts'

type Message = { id: number; staff: boolean; text: string; createdAt?: string; attachments?: TicketAttachmentView[] }
type ExpertTicket = Ticket & { messages: Message[] }
type Snapshot = { ticket: ExpertTicket | null; delivery: OrderConversationDelivery | null; secureInputActive?: boolean; replyContext?: OrderReplyContext }
const STATUS: Record<string, string> = { PENDING: 'منتظر پاسخ مشتری', OPEN: 'منتظر پاسخ کارشناس', CLOSED: 'گفت‌وگو بسته شد' }

async function request(endpoint: string, signal?: AbortSignal, input?: unknown, files: File[] = []) {
  const response = await fetch(endpoint, { cache: 'no-store', signal, ...(input !== undefined ? { method: 'POST', ...ticketFormBody(input as Record<string, unknown>, files) } : {}) })
  const value = await response.json()
  if (!response.ok) throw new Error(value.error || 'دریافت گفت‌وگو ممکن نشد.')
  return value as Snapshot
}

export default function ExpertOrderTicket({ endpoint, writable = true, allowCompletion = true, onCompleted, deliveryTemplate, variantName = '' }: { endpoint: string; writable?: boolean; allowCompletion?: boolean; onCompleted?: () => void; deliveryTemplate?: ProductDeliveryTemplate | null; variantName?: string }) {
  const params = useParams<{ id?: string }>()
  const orderId = Number(params?.id)
  const panel = useRef<HTMLElement>(null)
  const titleId = useId()
  const guidanceId = useId()
  const messageInput = useRef<HTMLTextAreaElement>(null)
  const [snapshot, setSnapshot] = useState<Snapshot>({ ticket: null, delivery: null })
  const [loaded, setLoaded] = useState(false)
  const [version, setVersion] = useState(0)
  const [compose, setCompose] = useState<'message' | 'detail' | 'verification' | 'complete' | null>(null)
  const [message, setMessage] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [details, setDetails] = useState<DeliveryDraft>(EMPTY_DELIVERY)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const completionKey = useRef<string | null>(null)
  const requestSequence = useRef(0)
  const mounted = useRef(false)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; requestSequence.current += 1 } }, [])

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const sequence = ++requestSequence.current
    const value = await request(endpoint, signal)
    if (mounted.current && sequence === requestSequence.current) { setSnapshot(value); setLoaded(true) }
  }, [endpoint])

  useEffect(() => {
    const controller = new AbortController()
    void refresh(controller.signal).catch(problem => { if (!controller.signal.aborted) { setError(problem instanceof Error ? problem.message : 'ارتباط برقرار نشد.'); setLoaded(true) } })
    return () => controller.abort()
  }, [refresh, version])
  useEffect(() => {
    const timer = window.setInterval(() => { if (!document.hidden && !busy) void refresh().catch(() => undefined) }, 12_000)
    return () => window.clearInterval(timer)
  }, [busy, refresh])

  const ticket = snapshot.ticket
  const isFormExpert = endpoint.includes('/forms/')
  useMessageViews(panel, !isFormExpert && writable ? `${endpoint}/seen` : null, ticket?.messages.filter(message => !message.staff && !message.receipt?.viewedAt).map(message => message.id) || [])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !compose) return
    setBusy(true); setError(''); setNotice('')
    const sequence = ++requestSequence.current
    try {
      if (compose === 'complete') {
        const key = completionKey.current || (completionKey.current = crypto.randomUUID())
        const body = { requestKey: key, version: ticket?.version ?? null, details: { items: details.items, note: details.note } }
        const result = await request(`/api/admin/store/orders/${orderId}/complete`, undefined, body)
        if (mounted.current && sequence === requestSequence.current) { setSnapshot(result); setCompose(null); setFiles([]); setMessage(''); completionKey.current = null; setNotice('نتیجه در گفت‌وگو ثبت شد و سفارش تکمیل شد.'); onCompleted?.() }
      } else {
        const purpose = compose === 'message' && isFormExpert ? 'detail' : compose
        const result = await request(endpoint, undefined, { purpose, message, version: ticket?.version ?? null }, isFormExpert ? [] : files)
        if (mounted.current && sequence === requestSequence.current) { setSnapshot(result); setCompose(null); setFiles([]); setMessage(''); setNotice(compose === 'detail' ? 'درخواست برای مشتری ارسال شد.' : 'پیام برای مشتری ارسال شد.') }
      }
    } catch (problem) { if (mounted.current && sequence === requestSequence.current) setError(problem instanceof Error ? problem.message : 'ثبت پیام ممکن نشد.') }
    finally { if (mounted.current) setBusy(false) }
  }

  if (loaded && !writable && !ticket && !snapshot.delivery) return null
  return <section id="expert-order-ticket" ref={panel} tabIndex={-1} className={`sa-card sa-noprint ${s.panel}`} aria-labelledby={titleId} aria-busy={busy || !loaded ? true : undefined}>
    <header className={s.head}><div><h3 id={titleId}>گفت‌وگو با مشتری</h3><small>{ticket ? `تیکت ${ticket.id.toLocaleString('fa-IR')} · ${STATUS[ticket.status] || ticket.status}` : snapshot.delivery ? 'سفارش تکمیل شده' : 'گفت‌وگویی برای این سفارش باز نشده'}</small></div><button type="button" className="btn btn-ghost" disabled={!loaded || busy} onClick={() => { setError(''); setVersion(value => value + 1) }}>تازه‌سازی</button></header>
    {error && <p className={s.error} role="alert">{error}</p>}{notice && <p className={s.notice} role="status">{notice}</p>}
    {!loaded && <p className={s.hint} role="status">در حال دریافت گفتگو…</p>}
    {ticket && <ol className={s.thread} aria-label="پیام‌های سفارش" tabIndex={0}>{ticket.messages.map(item => <li key={item.id} data-message-id={item.id} className={item.staff ? s.fromStaff : s.fromCustomer}><div className={s.messageHead}><b>{item.staff ? 'کارشناس' : 'مشتری'}</b>{item.createdAt && <time>{new Date(item.createdAt).toLocaleString('fa-IR', { dateStyle: 'short', timeStyle: 'short' })}</time>}</div><p dir="auto">{item.text}</p><TicketAttachmentList files={item.attachments} />{!isFormExpert && item.staff && <MessageReceipt value={item.receipt} showSms />}</li>)}</ol>}
    {snapshot.delivery && <section className={s.result} aria-label="نتیجهٔ ثبت‌شده برای مشتری"><h4>نتیجهٔ تحویل</h4>{snapshot.delivery.deliveredAt && <time>{new Date(snapshot.delivery.deliveredAt).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })}</time>}<DeliveredDetails orderId={snapshot.delivery.orderId} items={snapshot.delivery.items} note={snapshot.delivery.note} files={snapshot.delivery.files} downloadBase={`/api/admin/store/orders/${snapshot.delivery.orderId}`} /></section>}
    {orderId > 0 && !isFormExpert && snapshot.secureInputActive !== false && !snapshot.delivery?.deliveredAt && <SecureRequests orderId={orderId} role="staff" disabled={!writable || busy} />}
      {writable && (ticket?.status !== 'CLOSED' || Boolean(snapshot.delivery?.deliveredAt)) && <div className={s.actions}>
      <button type="button" className="btn btn-secondary" onClick={() => { setCompose('message'); setMessage(''); setFiles([]) }}>ارسال پیام</button>
        {ticket?.status !== 'CLOSED' && !snapshot.delivery?.deliveredAt && <button type="button" className="btn btn-secondary" onClick={() => { setCompose('detail'); setMessage('') }}>درخواست پاسخ مشتری</button>}
        {(isFormExpert || orderId > 0) && ticket?.status !== 'CLOSED' && !snapshot.delivery?.deliveredAt && <button type="button" className="btn btn-secondary" onClick={() => { setCompose('verification'); setMessage('') }}>درخواست تأیید ورود</button>}
        {allowCompletion && !isFormExpert && ticket?.status !== 'CLOSED' && snapshot.delivery?.deliveredAt == null && orderId > 0 && <button type="button" className="btn btn-primary" onClick={() => { setCompose('complete'); setDetails(deliveryTemplate ? draftFromTemplate(deliveryTemplate, variantName) : EMPTY_DELIVERY); setFiles([]) }}>ثبت نتیجه و تکمیل سفارش</button>}
    </div>}
    {compose && <form className={s.composer} onSubmit={submit}>
      <h4>{compose === 'complete' ? 'نتیجهٔ انجام سفارش' : compose === 'detail' ? 'درخواست پاسخ مشتری' : compose === 'verification' ? 'تأیید در سرویس اصلی' : 'پیام به مشتری'}</h4>
      {compose === 'complete' ? <>
        <p className={s.hint}>یک یا چند مورد را ثبت کنید. اگر فقط فایل یا توضیح دارید، همان کافی است. پس از ثبت، سفارش تکمیل می‌شود و تأیید مشتری لازم نیست.</p>
        <DeliveryDetailsEditor orderId={orderId} value={details} onChange={setDetails} hasPrevious={Boolean(snapshot.delivery)} title="اطلاعات تحویل" hint="اطلاعات دسترسی محرمانه رمزنگاری می‌شود و فقط خریدار این سفارش می‌بیند." />
      </> : <>
        {!isFormExpert && snapshot.replyContext && (compose === 'message' || compose === 'detail') && <OrderReplyDraftPicker context={snapshot.replyContext} disabled={busy} hasDraft={!!message.trim()} onApply={draft => { setMessage(draft.text); setCompose(draft.purpose); messageInput.current?.focus() }} />}
        {compose === 'verification' ? <p>از مشتری بخواهید تأیید را در سایت یا برنامهٔ اصلی سرویس انجام دهد. کد ورود را در گفتگو درخواست نکنید.</p> : <label><span>متن پیام</span><textarea ref={messageInput} className="input" rows={3} value={message} onChange={event => setMessage(event.target.value)} maxLength={1500} required disabled={busy} aria-describedby={guidanceId} /></label>}
        {!isFormExpert && compose !== 'verification' && <TicketAttachmentPicker files={files} onChange={setFiles} disabled={busy} />}
        <small id={guidanceId} className={s.hint}>{EXPERT_TICKET_SECURITY}</small>
      </>}
      <div className={s.actions}><button type="submit" className="btn btn-primary" disabled={busy || compose !== 'complete' && compose !== 'verification' && !message.trim()}>{busy ? 'در حال ثبت…' : compose === 'complete' ? 'ثبت نتیجه و تکمیل سفارش' : compose === 'detail' ? 'ارسال درخواست پاسخ' : 'ارسال پیام'}</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setCompose(null)}>بستن</button></div>
    </form>}
  </section>
}
