'use client'

import { useEffect, useId, useRef, useState } from 'react'
import type { BuilderDoc } from '@/modules/site/domain/builder'
import { MAX_REVIEW_BODY, MAX_REVIEW_NOTES, type BuilderReviewNote, type BuilderReviews, type ReviewAlerts } from '@/modules/site/domain/builder-reviews'
import { collectLayers } from './review-layers'
import type { Sel } from './state'
import './preview-review.css'
import './layer-reviews.css'

type L = (en: string, fa: string) => string
type Props = {
  pageId: string
  revision?: string
  doc: BuilderDoc
  selection: Sel | null
  pending: boolean
  select: (target: Sel) => void
  fa: boolean
  L: L
}
type Change = { action: 'resolve' | 'reopen' | 'remove'; id: string }
  | { action: 'alerts'; alerts: ReviewAlerts; expected: ReviewAlerts }
  | { action: 'add'; layerId: string; body: string; parentId?: string; revision?: string }

function layerId(sel: Sel) {
  return sel.kind === 'widget' ? sel.widgetId : sel.kind === 'column' ? sel.columnId : sel.sectionId
}

function choices(doc: BuilderDoc, L: L) {
  return collectLayers(doc.sections).map(layer => ({
    id: layerId(layer.target), target: layer.target,
    name: layer.path + ' · ' + (layer.layerName || L(layer.en, layer.fa)),
  }))
}

function useDiscussion(pageId: string, L: L) {
  const [data, setData] = useState<BuilderReviews>()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const active = useRef<AbortController | null>(null)
  async function request(change?: Change) {
    if (active.current) return false
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setProblem('')
    try {
      const endpoint = '/api/admin/builder/reviews'
      const response = await fetch(change ? endpoint : endpoint + '?pageId=' + encodeURIComponent(pageId), {
        signal: controller.signal, cache: 'no-store',
        ...(change ? { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pageId, version: data?.version, ...change }) } : {}),
      })
      const result = response.ok ? await response.json().catch(() => null) : null
      if (controller.signal.aborted) return false
      if (response.ok && Array.isArray(result?.notes) && typeof result.version === 'string') {
        setData(result)
        return result as BuilderReviews
      }
      if (response.status === 409) {
        setProblem(L('The discussion or design changed. Refresh notes and check the saved design before retrying.',
          'گفت‌وگو یا طرح تغییر کرده است. یادداشت‌ها را تازه کنید و پیش از تلاش دوباره نسخهٔ ذخیره‌شده را بررسی کنید.'))
      } else if ([401, 403, 404].includes(response.status)) {
        setData(undefined)
        setProblem(L('This review is unavailable or your access has changed.', 'این بازبینی در دسترس نیست یا دسترسی شما تغییر کرده است.'))
      } else {
        setProblem(L('Could not complete this request. Check the layer and refresh notes.', 'درخواست انجام نشد. لایه را بررسی و یادداشت‌ها را تازه کنید.'))
      }
    } catch {
      if (!controller.signal.aborted) setProblem(L('Connection lost. Refresh notes before retrying.', 'ارتباط قطع شد. پیش از تلاش دوباره یادداشت‌ها را تازه کنید.'))
    } finally {
      if (active.current === controller) { active.current = null; setBusy(false) }
    }
    return false
  }
  function close() {
    active.current?.abort()
    active.current = null
    setBusy(false)
    setData(undefined)
    setProblem('')
  }
  return { data, busy, problem, request, close }
}

const timestamps = {
  fa: new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }),
  en: new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }),
}

function DiscussionAlerts({ data, request, L }: { data: BuilderReviews; request: (change: Change) => Promise<unknown>; L: L }) {
  if (!data.notes.some(note => note.authorId === data.viewerId)) return null
  return <label className="bld-note-alerts">{L('My inbox alerts for this design', 'اعلان‌های این طرح در صندوق من')}
    <select className="select" data-review-alerts="" value={data.alerts} onChange={event => {
      const alerts = event.currentTarget.value
      if (alerts === 'all' || alerts === 'replies' || alerts === 'off')
        void request({ action: 'alerts', alerts, expected: data.alerts })
    }}>
      <option value="all">{L('Replies and status changes', 'پاسخ‌ها و تغییر وضعیت گفت‌وگو')}</option>
      <option value="replies">{L('Replies only', 'فقط پاسخ‌ها')}</option>
      <option value="off">{L('Off for this design', 'خاموش برای این طرح')}</option>
    </select>
  </label>
}

function Author({ note, fa, L }: { note: BuilderReviewNote; fa: boolean; L: L }) {
  return <div className="bld-note-author">
    <bdi>{note.authorName || L('Editor', 'ویراستار')}</bdi>
    <time dateTime={note.createdAt}>{timestamps[fa ? 'fa' : 'en'].format(new Date(note.createdAt))}</time>
  </div>
}

function focusDiscussion(article: HTMLElement | null) {
  if (!article) return
  article.focus({ preventScroll: true })
  article.scrollIntoView({ block: 'nearest' })
}

export default function LayerReviews({ pageId, revision, doc, selection, pending, select, fa, L }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const { data, busy, problem, request, close } = useDiscussion(pageId, L)
  const [layers, setLayers] = useState<ReturnType<typeof choices>>([])
  const [anchor, setAnchor] = useState('')
  const [body, setBody] = useState('')
  const [responding, setResponding] = useState<string>()
  const [resolved, setResolved] = useState(false)
  const [removing, setRemoving] = useState('')
  const composer = useRef<HTMLTextAreaElement>(null)
  const openButton = useRef<HTMLButtonElement>(null)
  const link = useRef('')
  const [linked, setLinked] = useState('')
  useEffect(() => {
    const target = new URLSearchParams(window.location.search).get('review')
    if (!target || !/^[a-f0-9-]{36}$/.test(target)) return
    // Defer until the editor is mounted. Opening still uses the normal protected notes request.
    const frame = requestAnimationFrame(() => {
      link.current = target
      openButton.current?.click()
    })
    return () => cancelAnimationFrame(frame)
  }, [pageId])
  const notes = data?.notes ?? []
  const threads = notes.filter(note => !note.parentId)
  const filtered = threads.filter(note => !!note.resolvedAt === resolved).reverse()
  const parent = threads.find(note => note.id === responding)
  const unavailable = responding ? !parent || !!parent.resolvedAt : pending || !revision || !layers.some(layer => layer.id === anchor)
  const full = notes.length >= MAX_REVIEW_NOTES
  function open() {
    const list = choices(doc, L)
    setLayers(list)
    if (!body) {
      setResponding(undefined)
      setAnchor(selection ? layerId(selection) : list[0]?.id ?? '')
    } else if (!list.some(layer => layer.id === anchor)) setAnchor('')
    setRemoving('')
    dialog.current?.showModal()
    const target = link.current
    link.current = ''
    setLinked('')
    void request().then(result => {
      if (!target || !result || !dialog.current?.open) return
      const thread = result.notes.find(item => item.id === target && !item.parentId)
      setLinked(target)
      if (thread) {
        setAnchor(thread.layerId)
        setResolved(!!thread.resolvedAt)
      }
    })
  }
  async function post() {
    if (unavailable || !body.trim() || !data || full) return
    if (await request({ action: 'add', layerId: parent?.layerId ?? anchor, body: body.trim(), revision, parentId: responding })) {
      setBody('')
      setResponding(undefined)
      setResolved(false)
    }
  }
  function remove(note: BuilderReviewNote) {
    if (note.authorId !== data?.viewerId || notes.some(n => n.parentId === note.id)) return null
    return removing === note.id ? <>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void request({ action: 'remove', id: note.id })}>{L('Confirm removal', 'تأیید حذف')}</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRemoving('')}>{L('Cancel', 'انصراف')}</button>
    </> : <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRemoving(note.id)}>{L('Remove', 'حذف')}</button>
  }
  return <>
    <button ref={openButton} type="button" className="btn btn-ghost btn-sm" aria-haspopup="dialog" data-layer-reviews-open="" onClick={open}>{L('Team notes', 'یادداشت‌های تیم')}</button>
    <dialog className="bld-review-dialog bld-notes" ref={dialog} aria-labelledby={heading} data-layer-reviews-dialog="" onClose={close}>
      <div className="bld-review-head">
        <h2 id={heading}>{L('Team notes', 'یادداشت‌های تیم')}</h2>
        <div className="bld-review-actions">
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void request()}>{L('Refresh notes', 'تازه‌سازی یادداشت‌ها')}</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => dialog.current?.close()}>{L('Close', 'بستن')}</button>
        </div>
      </div>
      <div className="bld-review-body">
        <p>{L('Only editors with access to this design can read these notes.', 'این یادداشت‌ها را فقط ویراستارانی می‌بینند که به این طرح دسترسی دارند.')}</p>
        {problem && <p role="alert">{problem}</p>}
        {linked && data && !threads.some(thread => thread.id === linked) && <p role="status">
          {L('This discussion is no longer available.', 'این گفت‌وگو دیگر در دسترس نیست.')}
        </p>}
        {busy && <p role="status">{L('Updating notes…', 'در حال به‌روزرسانی یادداشت‌ها…')}</p>}
        {data && <fieldset disabled={busy}>
          <DiscussionAlerts data={data} request={request} L={L} />
          {responding ? <div className="bld-review-actions">
            <span>{parent && !parent.resolvedAt ? L('Reply to', 'پاسخ به') + ' ' + (parent.authorName || L('Editor', 'ویراستار')) : L('Thread no longer open', 'گفت‌وگو دیگر باز نیست')}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setResponding(undefined)}>{L('End reply', 'خروج از پاسخ')}</button>
          </div> : <label>
            {L('Layer', 'لایه')}
            <select className="select" value={anchor} onChange={e => setAnchor(e.target.value)}>
              {!anchor && <option value="">{L('Choose a layer', 'انتخاب لایه')}</option>}
              {layers.map(layer => <option key={layer.id} value={layer.id}>{layer.name}</option>)}
            </select>
          </label>}
          {!responding && unavailable && <p>{L('Save the design with a layer before starting a discussion.', 'برای شروع گفت‌وگو، طرح را همراه با لایهٔ موردنظر ذخیره کنید.')}</p>}
          {full && <p>{L('The note limit is reached. Remove an old note first.', 'ظرفیت یادداشت‌ها پر است. ابتدا یک یادداشت قدیمی را حذف کنید.')}</p>}
          <label>{responding ? L('Reply', 'پاسخ') : L('New note', 'یادداشت تازه')}
            <textarea ref={composer} rows={3} dir="auto" className="input" maxLength={MAX_REVIEW_BODY} value={body} onChange={e => setBody(e.target.value)} />
          </label>
          <div className="bld-review-actions">
            <button type="button" className="btn btn-primary btn-sm" disabled={!!unavailable || full || !body.trim()} onClick={() => void post()}>{responding ? L('Post reply', 'ثبت پاسخ') : L('Add note', 'ثبت یادداشت')}</button>
            <span className="num" dir="ltr">{body.length} / {MAX_REVIEW_BODY}</span>
          </div>
          <div className="bld-review-actions">
            {[false, true].map(done => <button type="button" key={String(done)} aria-pressed={resolved === done} className="btn btn-ghost btn-sm" onClick={() => setResolved(done)}>
              {done ? L('Resolved', 'انجام‌شده') : L('Open', 'باز')} ({threads.filter(n => !!n.resolvedAt === done).length})
            </button>)}
          </div>
          {!filtered.length && <p role="status">{resolved ? L('No resolved threads.', 'گفت‌وگوی انجام‌شده‌ای نیست.') : L('No open threads.', 'گفت‌وگوی بازی نیست.')}</p>}
          {filtered.map(root => {
            const current = !pending && root.revision === revision && layers.find(layer => layer.id === root.layerId)
            return <article key={root.id} className="bld-note-thread" data-linked-review={linked === root.id || undefined}
              tabIndex={-1} ref={linked === root.id ? focusDiscussion : undefined}>
              {linked === root.id && <strong>{L('From your inbox', 'از صندوق اعلان‌های شما')}</strong>}
              {current ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => { dialog.current?.close(); select(current.target) }}>
                {L('Go to', 'رفتن به')} <bdi>{current.name}</bdi>
              </button> : <span>{pending ? L('Saved design', 'طرح ذخیره‌شده') : L('Earlier design or removed layer', 'نسخهٔ پیشین یا لایهٔ حذف‌شده')}</span>}
              <Author note={root} fa={fa} L={L} />
              <p dir="auto">{root.body}</p>
              {notes.filter(n => n.parentId === root.id).map(reply => <div className="bld-note-reply" key={reply.id}>
                <Author note={reply} fa={fa} L={L} />
                <p dir="auto">{reply.body}</p>
                {remove(reply)}
              </div>)}
              <div className="bld-review-actions">
                {!resolved && <button type="button" className="btn btn-ghost btn-sm" disabled={!!body.trim() && responding !== root.id}
                  onClick={() => { setResponding(root.id); composer.current?.focus() }}>{L('Reply', 'پاسخ')}</button>}
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void request({ action: resolved ? 'reopen' : 'resolve', id: root.id })}>
                  {resolved ? L('Reopen', 'بازگشایی') : L('Resolve', 'انجام شد')}
                </button>
                {remove(root)}
              </div>
            </article>
          })}
        </fieldset>}
      </div>
    </dialog>
  </>
}
