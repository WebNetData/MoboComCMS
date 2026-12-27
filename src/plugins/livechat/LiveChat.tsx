'use client'

import Link from '@/platform/routing/Link'
import { keyedItems } from '@/shared/keyed-items'
import { useHumanCheck } from '@/extensions/sdk/human-check'
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from 'react'
import type { PluginProps } from '../types'
import { usePathname } from '@/platform/routing/navigation'
import { useTranslationDocument } from '@/i18n/TranslationDocument'
import { chatShownOn, chatTextParts } from '@/extensions/sdk/livechat'

type Message = { id: number; sender: 'VISITOR' | 'BOT' | 'AGENT' | 'SYSTEM'; body: string; at: string }
function streamRecord(event: Event): Record<string, unknown> | null {
  try {
    const data: unknown = JSON.parse((event as MessageEvent).data)
    return data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : null
  } catch {
    return null
  }
}

function isMessage(data: Record<string, unknown> | null): data is Message {
  return !!data && Number.isSafeInteger(data.id) && typeof data.body === 'string' && typeof data.at === 'string'
    && (data.sender === 'VISITOR' || data.sender === 'BOT' || data.sender === 'AGENT' || data.sender === 'SYSTEM')
}

async function pollChat(since: number, signal: AbortSignal) {
  const response = await fetch(`/api/chat?since=${since}`, { cache: 'no-store', signal }).catch(() => null)
  if (!response?.ok) return null
  return await response.json().catch(() => null) as { status: string | null; messages: Message[] } | null
}

const noPollResult = () => null

/** The poller owns the request and its timer for the lifetime of the subscriber. */
function createChatPoller(enabled: boolean, delay: number, since: () => number) {
  let latest: Awaited<ReturnType<typeof pollChat>> = null
  function subscribe(notify: () => void) {
    if (!enabled) return () => undefined
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function refresh() {
      const data = await pollChat(since(), controller.signal)
      if (controller.signal.aborted) return
      timer = setTimeout(refresh, delay)
      if (data) {
        latest = data
        notify()
      }
    }
    timer = setTimeout(refresh, delay)
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }
  return { subscribe, getSnapshot: () => latest }
}

type State = { places?: string[]; botName: string; welcome: string; online: boolean; offlineMessage: string; askContact: boolean; assistantEnabled?: boolean; continuous?: boolean; ticketUrl?: string; conversation: { status: string; rated: boolean; hasContact: boolean } | null; messages: Message[] }

const STATUS: Record<string, string> = { BOT: 'پاسخ‌گویی با دستیار هوشمند', WAITING: 'در انتظار اپراتور', OPEN: 'اپراتور در گفت‌وگوست', CLOSED: 'گفت‌وگو بسته شد' }
const time = (value: string) => new Date(value).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })

/** Links to this site in chat text become clickable; everything else stays plain text. */
function Text({ body }: { body: string }) {
  return <>{keyedItems(chatTextParts(body)).map(({ value: part, key }) => part.href ? <Link key={key} href={part.href}>{part.text}</Link> : <span key={key}>{part.text}</span>)}</>
}

function ChatHeader({ current, state, close }: { current: string; state: State; close: () => void }) {
  return <header className="lc-head">
        <span className="lc-avatar" aria-hidden="true">{current === 'OPEN' ? '👤' : '✦'}</span>
        <div><b>{current === 'OPEN' || current === 'WAITING' ? 'پشتیبانی آنلاین' : state.botName}</b><small><i className={`lc-dot${state.online ? ' is-on' : ''}`} />{STATUS[current] || (state.online ? 'آنلاین — معمولاً در چند ثانیه پاسخ می‌دهیم' : 'اپراتورها آفلاین؛ دستیار پاسخ می‌دهد')}</small></div>
        <button type="button" className="lc-close" onClick={close} aria-label="بستن گفت‌وگو"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
      </header>
}

function ChatMessages({ messages, botName }: { messages: Message[]; botName: string }) {
  return <>{messages.map((message) => message.sender === 'SYSTEM'
          ? <p key={message.id} className="lc-system">{message.body}</p>
          : <div key={message.id} className={`lc-msg ${message.sender === 'VISITOR' ? 'is-me' : message.sender === 'AGENT' ? 'is-agent' : 'is-bot'}`}>
            {message.sender !== 'VISITOR' && <small className="lc-who">{message.sender === 'AGENT' ? 'اپراتور' : botName}</small>}
            <p><Text body={message.body} /></p><time>{time(message.at)}</time>
          </div>)}</>
}

type ChatSession = {
  pathname: string
  translatedGuest: boolean
}

function useChatSession({ pathname, translatedGuest }: ChatSession) {
  const [open, setOpen] = useState(false)
  const closeChat = useCallback(() => setOpen(false), [])
  const human = useHumanCheck('message')
  const [state, setState] = useState<State | null>(null)
  const visible = !!state && chatShownOn(state.places || [], pathname)
  const [messages, setMessages] = useState<Message[]>([])
  const [status, setStatus] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const sendPending = useRef(false)
  const contactPending = useRef(false)
  const [error, setError] = useState('')
  const [unread, setUnread] = useState(0)
  const openChat = useCallback(() => {
    setOpen(true)
    setUnread(0)
  }, [])
  const [contact, setContact] = useState({ name: '', contact: '' })
  const [contactSaved, setContactSaved] = useState(false)
  const [rated, setRated] = useState(false)
  const [live, setLive] = useState(false)
  const [agentTyping, setAgentTyping] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const lastId = useRef(0)
  const openRef = useRef(open)
  const typingSent = useRef(0)
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const receiveTyping = useCallback(() => {
    setAgentTyping(true)
    if (typingTimer.current) clearTimeout(typingTimer.current)
    typingTimer.current = setTimeout(() => setAgentTyping(false), 4000)
  }, [])
  useEffect(() => { openRef.current = open }, [open])

  /** Adds new messages once (the stream, the send response and polling may all deliver the same one). */
  const merge = useCallback((incoming: Message[]) => {
    if (!incoming.length) return
    lastId.current = Math.max(lastId.current, ...incoming.map((m) => m.id))
    setMessages((current) => {
      const fresh = incoming.filter((m) => !current.some((c) => c.id === m.id))
      // The visitor's own message may arrive on the stream before the send finishes: drop its placeholder.
      const kept = current.filter((c) => !(c.id < 0 && fresh.some((m) => m.sender === 'VISITOR' && m.body === c.body)))
      return fresh.length || kept.length !== current.length ? [...kept, ...fresh] : current
    })
    const replies = incoming.filter((m) => m.sender !== 'VISITOR').length
    if (replies && !openRef.current) setUnread((count) => count + replies)
  }, [])

  const load = useCallback(async (signal: AbortSignal) => {
    const response = await fetch('/api/chat', {
      cache: 'no-store',
      credentials: translatedGuest ? 'omit' : 'same-origin',
      signal,
    }).catch(() => null)
    if (!response?.ok) return
    const data: State | null = await response.json().catch(() => null)
    if (signal.aborted || !data || !Array.isArray(data.messages)) return
    setState(data)
    setMessages(data.messages)
    setStatus(data.conversation?.status || null)
    setRated(!!data.conversation?.rated)
    setContactSaved(!!data.conversation?.hasContact)
    lastId.current = data.messages.at(-1)?.id || 0
  }, [translatedGuest])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    if (new URLSearchParams(window.location.search).get('chat') === '1') openChat()
    return () => controller.abort()
  }, [load, pathname, openChat])

  // Live updates over server-sent events once a conversation exists; the browser reconnects by itself.
  const hasConversation = status !== null
  useEffect(() => {
    if (!visible || !hasConversation || typeof EventSource === 'undefined') return
    let failures = 0
    const source = new EventSource(`/api/chat/stream?since=${lastId.current}`)
    source.addEventListener('ready', () => { failures = 0; setLive(true) })
    source.addEventListener('message', (event) => {
      const message = streamRecord(event)
      if (!isMessage(message)) return
      merge([message])
      setAgentTyping(false)
    })
    source.addEventListener('status', (event) => {
      const data = streamRecord(event)
      if (typeof data?.status === 'string') setStatus(data.status)
    })
    source.addEventListener('typing', receiveTyping)
    source.onerror = () => {
      setLive(false)
      // Three failed connections in a row: fall back to polling.
      if (++failures >= 3) source.close()
    }
    return () => { source.close(); if (typingTimer.current) clearTimeout(typingTimer.current); typingTimer.current = null; setLive(false) }
  }, [visible, hasConversation, merge, receiveTyping])

  // Fallback polling (no EventSource, or the stream keeps failing): every 3 s while open, 25 s for the badge.
  const pollEnabled = visible && hasConversation && !live
  const pollDelay = open ? 3000 : 25_000
  const poller = useMemo(() => createChatPoller(pollEnabled, pollDelay, () => lastId.current), [pollEnabled, pollDelay])
  const pollResult = useSyncExternalStore(poller.subscribe, poller.getSnapshot, noPollResult)
  useEffect(() => {
    if (!pollResult) return
    if (pollResult.status) setStatus(pollResult.status)
    if (Array.isArray(pollResult.messages)) merge(pollResult.messages)
  }, [pollResult, merge])

  /** Lets the operator see "typing…" (at most every 3 s, only when a person is on the other side). */
  function onType(value: string) {
    setText(value)
    if (!value.trim() || (status !== 'OPEN' && status !== 'WAITING') || Date.now() - typingSent.current < 3000) return
    typingSent.current = Date.now()
    void fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'typing' }) }).catch(() => null)
  }

  useEffect(() => { if (open) list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }) }, [open, messages.length, sending])

  async function send(event?: FormEvent) {
    event?.preventDefault()
    const body = text.trim()
    if (!body || sendPending.current || ((!status || status === 'CLOSED') && !human.ready)) return
    sendPending.current = true
    setSending(true); setError(''); setText('')
    const optimistic: Message = { id: -Date.now(), sender: 'VISITOR', body, at: new Date().toISOString() }
    setMessages((current) => [...current, optimistic])
    const response = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body, pageUrl: window.location.pathname, humanCheck: human.token }) }).catch(() => null)
    const data = await response?.json().catch(() => null)
    sendPending.current = false
    setSending(false); human.reset()
    if (!response?.ok) { setError(data?.error || 'ارسال نشد؛ دوباره تلاش کنید'); setMessages((current) => current.filter((m) => m.id !== optimistic.id)); setText(body); return }
    setMessages((current) => current.filter((m) => m.id !== optimistic.id))
    merge(data.messages)
    setStatus(data.status)
  }

  async function operator() {
    if (sendPending.current) return
    sendPending.current = true
    setSending(true)
    const response = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'operator', humanCheck: human.token }) }).catch(() => null)
    const data = await response?.json().catch(() => null)
    sendPending.current = false
    setSending(false)
    if (response?.ok) { merge(data.messages || []); setStatus('WAITING') }
    else setError(data?.error || 'درخواست همکار ثبت نشد؛ دوباره تلاش کنید یا تیکت بسازید')
  }

  async function saveContact(event: FormEvent) {
    event.preventDefault()
    if (contactPending.current) return
    contactPending.current = true
    const response = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'contact', ...contact }) }).catch(() => null)
    const data = await response?.json().catch(() => null)
    contactPending.current = false
    if (response?.ok) setContactSaved(true); else setError(data?.error || 'ثبت نشد')
  }

  async function rate(value: number) {
    const response = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'rate', rating: value }) }).catch(() => null)
    if (response?.ok) setRated(true)
  }

  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send() } }
  return { open, closeChat, state, visible, list, messages, status, text, sending, error, unread, contact, setContact, contactSaved, rated, agentTyping, openChat, onType, onKey, send, operator, saveContact, rate, human }
}

const getChatViewport = () => window.matchMedia('(max-width: 560px)')
const isMobileViewport = () => getChatViewport().matches
const desktopViewport = () => false

function subscribeToViewport(notify: () => void) {
  const media = getChatViewport()
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

function useChatDialog(open: boolean, visible: boolean, panel: { current: HTMLDialogElement | null }, close: () => void) {
  const mobile = useSyncExternalStore(subscribeToViewport, isMobileViewport, desktopViewport)
  useEffect(() => {
    const dialog = panel.current
    if (!open || !visible || !dialog) return
    if (mobile) dialog.showModal()
    else dialog.show()
    dialog.querySelector<HTMLButtonElement>('.lc-close')?.focus({ preventScroll: true })
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.key !== 'Escape') return
      event.preventDefault()
      close()
    }
    if (!mobile) document.addEventListener('keydown', onKeyDown)
    return () => {
      if (!mobile) document.removeEventListener('keydown', onKeyDown)
      dialog.close()
    }
  }, [open, visible, panel, close, mobile])
  return mobile
}

type Contact = { name: string; contact: string }

function ChatContact({ contact, setContact, saveContact }: {
  contact: Contact
  setContact: (value: Contact) => void
  saveContact: (event: FormEvent) => void
}) {
  return <form className="lc-contact" onSubmit={saveContact}>
          <b>برای اینکه پاسخ را از دست ندهید</b>
          <input className="input" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} placeholder="نام شما" aria-label="نام" />
          <input className="input" dir="ltr" value={contact.contact} onChange={(e) => setContact({ ...contact, contact: e.target.value })} placeholder="موبایل یا ایمیل" aria-label="موبایل یا ایمیل" required />
          <button type="submit" className="btn btn-primary btn-sm">ثبت</button>
        </form>
}

function ChatControls({ session, state, current }: {
  session: ReturnType<typeof useChatSession>
  state: State
  current: string
}) {
  const { status, error, operator, sending, human, send, text, onType, onKey } = session
  const newConversation = !status || status === 'CLOSED'
  return <>{error && <p className="lc-error" role="alert">{error}</p>}
      {current === 'BOT' && <button type="button" className="lc-human" onClick={() => void operator()} disabled={sending}>👤 گفت‌وگو با اپراتور</button>}
      <Link className="lc-human" href="/dashboard/tickets">ثبت تیکت و پیگیری پاسخ همکار</Link>
      {state.assistantEnabled && state.continuous && current === 'WAITING' && <p className="lc-system">تا پاسخ همکار می‌توانید از دستیار هم سؤال کنید.</p>}
      {newConversation && human.widget}
      <form className="lc-input" onSubmit={send}>
        <textarea value={text} onChange={(e) => onType(e.target.value)} onKeyDown={onKey} rows={1} maxLength={2000} placeholder={current === 'CLOSED' ? 'برای شروع گفت‌وگوی تازه بنویسید…' : 'پیام خود را بنویسید…'} aria-label="پیام" />
        <button type="submit" disabled={sending || (newConversation && !human.ready) || !text.trim()} aria-label="ارسال"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.6l.1 6.5L15 12l-11.5 1.9z" transform="rotate(180 12 12)" /></svg></button>
      </form></>
}

function ChatTrigger({ trigger, open, panelId, locale, translatedGuest, close, openChat, unread }: {
  trigger: { current: HTMLButtonElement | null }
  open: boolean
  panelId: string
  locale: PluginProps['locale']
  translatedGuest: boolean
  close: () => void
  openChat: () => void
  unread: number
}) {
  const fa = locale === 'fa'
  return <button ref={trigger} type="button" className={`lc-bubble${open ? ' is-open' : ''}`} onClick={() => {
      if (open) close()
      else if (translatedGuest) {
        const url = new URL(window.location.href)
        url.searchParams.set('chat', '1')
        window.location.assign(url.href)
      } else openChat()
    }} aria-expanded={open} aria-controls={panelId} aria-label={fa ? (open ? 'بستن گفت‌وگو' : 'گفت‌وگوی آنلاین') : (open ? 'Close chat' : 'Live chat')}>
      {open ? <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg> : <><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M5 18.5 3.5 21l.8-4A8 8 0 1 1 7 19.2" /><path d="M8 10h8M8 14h5" /></svg><span>{fa ? 'پشتیبانی آنلاین' : 'Live support'}</span></>}
      {unread > 0 && !open && <i className="lc-badge">{unread.toLocaleString(locale)}</i>}
    </button>
}

function ChatTranscript({ session, state, current }: {
  session: ReturnType<typeof useChatSession>
  state: State
  current: string
}) {
  const { list, messages, sending, agentTyping, contactSaved, contact, setContact, saveContact, rated, rate } = session
  const showContact = !contactSaved && state.askContact && (current === 'WAITING' || current === 'OPEN')
  return <div className="lc-list" ref={list} aria-live="polite">
        <div className="lc-msg is-bot"><p>{state.welcome}</p></div>
        <ChatMessages messages={messages} botName={state.botName} />
        {(sending || agentTyping) && <div className="lc-msg is-bot lc-typing" aria-label={agentTyping ? 'اپراتور در حال نوشتن است' : 'در حال نوشتن'}><span /><span /><span /></div>}
        {showContact && <ChatContact contact={contact} setContact={setContact} saveContact={saveContact} />}
        {current === 'CLOSED' && !rated && <div className="lc-rate"><b>از این گفت‌وگو راضی بودید؟</b><div className="rv-tiles is-sm">{[1, 2, 3, 4, 5].map((star) => <button key={star} type="button" className={`tone-${star}`} onClick={() => void rate(star)} aria-label={`${star.toLocaleString('fa-IR')} از ۵`}><b aria-hidden="true">{star.toLocaleString('fa-IR')}</b></button>)}</div></div>}
        {current === 'CLOSED' && rated && <p className="lc-system">سپاس از بازخورد شما 🌷</p>}
      </div>
}

export default function LiveChat({ locale }: PluginProps) {
  const pathname = usePathname()
  const { scope, target } = useTranslationDocument()
  const translatedGuest = scope === 'public' && Boolean(target)
  const panelId = useId()
  const panel = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const session = useChatSession({ pathname, translatedGuest })
  const {
    open, closeChat, state, visible, status, unread, openChat,
  } = session
  const close = useCallback(() => {
    closeChat()
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
  }, [closeChat])
  const mobile = useChatDialog(open, visible, panel, close)
  if (!state || !visible) return null
  const current = status || 'NEW'

  return <div className="lc-root notranslate" dir="rtl" translate="no">
    {open && <dialog ref={panel} id={panelId} className="lc-panel" aria-modal={mobile || undefined} aria-label="گفت‌وگوی آنلاین"
      style={{ position: mobile ? 'fixed' : 'relative', margin: 0, padding: 0, maxWidth: 'none', maxHeight: 'none' }}
      onCancel={event => { event.preventDefault(); close() }}>
      <ChatHeader current={current} state={state} close={close} />
      <ChatTranscript session={session} state={state} current={current} />
      <ChatControls session={session} state={state} current={current} />
    </dialog>}
    <ChatTrigger trigger={trigger} open={open} panelId={panelId} locale={locale}
      translatedGuest={translatedGuest} close={close} openChat={openChat} unread={unread} />
  </div>
}
