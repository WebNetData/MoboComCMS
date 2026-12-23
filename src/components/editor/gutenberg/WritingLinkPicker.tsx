'use client'

import { useEffect, useRef, useState } from 'react'
import type { Editor } from '@tiptap/core'
import type { WritingLink } from '@/modules/editor/domain/writing-links'
import { safeLinkHref } from '@/modules/editor/domain/rich-text'
import styles from './WritingLinkPicker.module.css'

type Props = { editor: Editor; endpoint: string; close: () => void; returnFocus: () => void }
type Lookup = { links: WritingLink[]; kind: 'idle' | 'loading' | 'ready' | 'error' }

export default function WritingLinkPicker({ editor, endpoint, close, returnFocus }: Props) {
  const [start] = useState(() => {
    const { from, to, empty } = editor.state.selection
    return {
      from, to, empty, document: editor.state.doc,
      link: String(editor.getAttributes('link').href || ''),
      selected: editor.state.doc.textBetween(from, to, ' ').trim().slice(0, 100),
    }
  })
  const [query, setQuery] = useState(start.selected)
  const [href, setHref] = useState(start.link)
  const [lookup, setLookup] = useState<Lookup>({ links: [], kind: 'idle' })
  const [issue, setIssue] = useState('')
  const request = useRef<AbortController | null>(null)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    field.current?.focus()
    return () => request.current?.abort()
  }, [])

  async function find() {
    const value = query.trim()
    if (value.length < 2) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setLookup({ links: [], kind: 'loading' })
    try {
      const response = await fetch(endpoint, {
        method: 'POST', cache: 'no-store', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'journal-links', query: value }),
      })
      if (!response.ok) throw Error('lookup')
      const { links } = await response.json() as { links: WritingLink[] }
      if (!controller.signal.aborted) setLookup({ links, kind: 'ready' })
    } catch {
      if (!controller.signal.aborted) setLookup({ links: [], kind: 'error' })
    }
  }

  function apply(value: string, title?: string) {
    if (editor.state.doc !== start.document) {
      setIssue('متن تغییر کرده است. ابزار پیوند را دوباره باز کنید.')
      return
    }
    const safe = value.trim() ? safeLinkHref(value.trim()) : ''
    if (safe === null) {
      setIssue('نشانی پیوند معتبر نیست.')
      return
    }
    const selection = editor.chain().setTextSelection({ from: start.from, to: start.to })
    if (!safe) selection.extendMarkRange('link').unsetLink().focus().run()
    else if (title && start.empty && !start.link) selection.insertContent({
      type: 'text', text: title, marks: [{ type: 'link', attrs: { href: safe } }],
    }).focus().run()
    else selection.extendMarkRange('link').setLink({ href: safe }).focus().run()
    close()
  }

  const cancel = () => { close(); returnFocus() }
  return <section className={styles.panel} aria-label="پیشنهاد پیوند مرتبط" onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); cancel() }
  }}>
    <div className={styles.controls}>
      <label><span>متن جست‌وجوی پیوند</span>
        <input ref={field} className="input" type="search" maxLength={100} value={query} onChange={event => {
          request.current?.abort()
          setQuery(event.currentTarget.value)
          setLookup({ links: [], kind: 'idle' })
        }} onKeyDown={event => {
          if (event.key === 'Enter') { event.preventDefault(); void find() }
        }} />
      </label>
      <button type="button" className="btn btn-ghost btn-sm" disabled={query.trim().length < 2 || lookup.kind === 'loading'} onClick={() => void find()}>جست‌وجوی پیوند</button>
    </div>
    {lookup.kind === 'loading' && <p role="status">در حال جست‌وجو…</p>}
    {lookup.kind === 'error' && <p role="alert">پیشنهادها دریافت نشدند. دوباره جست‌وجو کنید.</p>}
    {lookup.kind === 'ready' && (lookup.links.length ? <ul className={styles.results}>
      {lookup.links.map(item => <li key={item.href}><button type="button" className="btn btn-ghost btn-sm"
        onClick={() => apply(item.href, item.title)}><bdi>{item.title}</bdi><small>{item.section}</small></button></li>)}
    </ul> : <p role="status">پیوند عمومی مرتبطی پیدا نشد.</p>)}
    <div className={styles.controls}>
      <label><span>نشانی پیوند</span><input className="input" dir="ltr" value={href} maxLength={2048}
        onChange={event => { setHref(event.currentTarget.value); setIssue('') }} /></label>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => apply(href)}>اعمال نشانی</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={cancel}>بستن</button>
    </div>
    {issue && <p role="alert">{issue}</p>}
  </section>
}
