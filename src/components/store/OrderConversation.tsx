'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { EXPERT_TICKET_SECURITY, type ExpertOrderTicket as Ticket } from '@/modules/support/domain/expert-order-ticket'
import type { OrderConversationDelivery } from '@/modules/store/domain/order-conversation'
import type { DeliveryNotice } from '@/modules/store/domain/delivery-details'
import type { DeliveryCardData } from '@/modules/store/domain/card-designs'
import { TicketAttachmentList, TicketAttachmentPicker, ticketFormBody, type TicketAttachmentView } from '@/components/TicketAttachments'
import DeliveredDetails from '@/components/store/DeliveredDetails'
import SecureRequests from '@/components/store/order-conversation/SecureRequests'
import s from '@/components/support/ExpertOrderTicket.module.css'
import ServicesPanel from '@/components/store/expert-operations/ServicesPanel'
import MessageReceipt from '@/components/support/MessageReceipt'
import { useMessageViews } from '@/components/support/useMessageViews'
import { BuyerOperationsStatus } from '@/components/store/expert-operations/OperationsPanel'

type Message = { id: number; staff: boolean; text: string; createdAt?: string; attachments?: TicketAttachmentView[] }
type ConversationTicket = Ticket & { messages: Message[] }
type Snapshot = { ticket: ConversationTicket | null; delivery: OrderConversationDelivery | null; assigneeName: string | null; status: string }

export default function OrderConversation({ orderId, resultOnly = false, presentation }: { orderId: number; resultOnly?: boolean; presentation?: { notices?: DeliveryNotice[]; card?: DeliveryCardData | null; note?: string } }) {
  const router = useRouter()
  const endpoint = `/api/store/orders/${orderId}/conversation`
  const conversationRoot = useRef<HTMLElement>(null)
  const [data, setData] = useState<Snapshot | null>(null)
  const [reply, setReply] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const requestSequence = useRef(0)
  const mounted = useRef(false)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; requestSequence.current += 1 } }, [])
  const load = useCallback(async (signal?: AbortSignal) => {
    const sequence = ++requestSequence.current
    try {
      const response = await fetch(endpoint, { cache: 'no-store', signal })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'دریافت گفتگو ممکن نشد.')
      if (!mounted.current || sequence !== requestSequence.current) return
      setData(result)
    } catch (problem) {
      if (mounted.current && sequence === requestSequence.current && !signal?.aborted) throw problem
    }
  }, [endpoint])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal).catch(problem => { if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : 'دریافت گفتگو ممکن نشد.') })
    return () => controller.abort()
  }, [load, revision])
  useEffect(() => {
    const timer = window.setInterval(() => { if (!document.hidden) void load().catch(() => undefined) }, 12_000)
    return () => window.clearInterval(timer)
  }, [load])

  useMessageViews(conversationRoot, resultOnly ? null : `${endpoint}/seen`, data?.ticket?.messages.filter(message => message.staff && !message.receipt?.viewedAt).map(message => message.id) || [])

  async function send(event: React.FormEvent) {
    event.preventDefault(); if (busy || !reply.trim() && !files.length) return
    setBusy(true); setError('')
    const sequence = ++requestSequence.current
    try {
      const response = await fetch(endpoint, { method: 'POST', ...ticketFormBody({ message: reply, version: data?.ticket?.version ?? null }, files) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'ارسال پاسخ ممکن نشد.')
      if (!mounted.current || sequence !== requestSequence.current) return
      setData(result); setReply(''); setFiles([])
      router.refresh()
    } catch (problem) { if (mounted.current && requestSequence.current === sequence) setError(problem instanceof Error ? problem.message : 'ارسال پاسخ ممکن نشد.') }
    finally { if (mounted.current) setBusy(false) }
  }

  if (resultOnly) return data?.delivery ? <section className={s.result} aria-label="نتیجهٔ سفارش"><h3>نتیجهٔ سفارش</h3><DeliveredDetails orderId={orderId} items={data.delivery.items} note={data.delivery.note} files={data.delivery.files} notices={presentation?.notices} card={presentation?.card} /></section> : null

  if (!data && !error) return <section className="sx-my-card" id="order-conversation" aria-busy="true"><p id="order-secure-input" role="status">در حال دریافت گفت‌وگوی سفارش…</p></section>
  if (error && !data) return <section className="sx-my-card" id="order-conversation"><p role="alert">{error}</p><button className="sx-link" type="button" onClick={() => { setError(''); setRevision(value => value + 1) }}>تلاش دوباره</button></section>
  return <section ref={conversationRoot} className="sx-my-card" id="order-conversation" aria-labelledby={`order-conversation-${orderId}`}>
    <header><h2 id={`order-conversation-${orderId}`}>گفتگو دربارهٔ سفارش</h2><p>{data?.assigneeName ? `کارشناس: ${data.assigneeName}` : 'تیم فروشگاه پاسخ‌گوی شماست'}</p></header>
    <BuyerOperationsStatus orderId={orderId} />
    {data?.delivery && <div className={s.result}><h3>نتیجهٔ انجام سفارش</h3>{data.delivery.deliveredAt && <time>{new Date(data.delivery.deliveredAt).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })}</time>}{presentation?.note && <p>{presentation.note}</p>}<DeliveredDetails orderId={orderId} items={data.delivery.items} note={data.delivery.note} files={data.delivery.files} notices={presentation?.notices} card={presentation?.card} /></div>}
    {error && <p role="alert">{error}</p>}
    {data?.ticket ? <ol className={s.thread} aria-label="پیام‌های گفتگو" tabIndex={0}>{data.ticket.messages.map(item => <li key={item.id} data-message-id={item.id} className={item.staff ? s.fromStaff : s.fromCustomer}><div className={s.messageHead}><b>{item.staff ? 'کارشناس' : 'شما'}</b>{item.createdAt && <time>{new Date(item.createdAt).toLocaleString('fa-IR', { dateStyle: 'short', timeStyle: 'short' })}</time>}</div><p dir="auto">{item.text}</p><TicketAttachmentList files={item.attachments} />{!item.staff && <MessageReceipt value={item.receipt} />}</li>)}</ol> : <p className={s.hint}>برای این سفارش هنوز گفتگویی ثبت نشده است. در صورت نیاز پیام خود را ارسال کنید.</p>}
    {data?.status !== 'CANCELLED' && <>{!data?.delivery?.deliveredAt && <SecureRequests orderId={orderId} role="customer" />}{!resultOnly && <form className={s.composer} onSubmit={send}><label><span>پیام شما</span><textarea className="input" rows={3} value={reply} onChange={event => setReply(event.target.value)} maxLength={4000} disabled={busy} aria-describedby={`order-conversation-security-${orderId}`} /></label><TicketAttachmentPicker files={files} onChange={setFiles} disabled={busy} /><small id={`order-conversation-security-${orderId}`} className={s.hint}>{EXPERT_TICKET_SECURITY}</small><div className={s.actions}><button type="submit" className="btn btn-primary" disabled={busy || !reply.trim() && !files.length}>{busy ? 'در حال ارسال…' : 'ارسال پاسخ'}</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { setError(''); setRevision(value => value + 1) }}>تازه‌سازی</button></div></form>}</>}
    <ServicesPanel orderId={orderId} role="customer" />
  </section>
}
