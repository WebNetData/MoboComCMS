'use client'

import Link from '@/components/AppLink'
import { useRouter } from '@/platform/routing/navigation'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useModuleEnabled } from '@/extensions/client/ExtensionProvider'
import { useI18n } from '@/i18n/LocaleProvider'

type Suggestion = { type: string; title: string; subtitle: string; url: string; image: string }
const TYPE_LABEL: Record<string, [string, string]> = {
  software: ['نرم‌افزار', 'Software'], game: ['بازی', 'Game'], title: ['فیلم و سریال', 'Film & TV'],
  album: ['آلبوم', 'Album'], track: ['آهنگ', 'Track'], artist: ['هنرمند', 'Artist'],
  product: ['محصول', 'Product'], post: ['مقاله', 'Article'], thread: ['تالار', 'Forum'],
}

/**
 * Header search: a button (and the "/" or Ctrl+K shortcut) opens a dialog with
 * live suggestions from /api/search; Enter opens the full results page.
 */
export default function SiteSearch({ className = '', floating = false }: { className?: string; floating?: boolean }) {
  const enabled = useModuleEnabled('search')
  const { dir, locale } = useI18n()
  const fa = locale === 'fa'
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const revealOption = useRef(false)
  const dialogId = useId()
  const listId = `${dialogId}-results`
  const [present, setPresent] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Suggestion[]>([])
  const [active, setActive] = useState(-1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)

  const label = fa ? 'جست‌وجو در سایت' : 'Search the site'
  const suggestionsLabel = fa ? 'پیشنهادها' : 'Suggestions'

  const open = useCallback(() => {
    if (floating) { setPresent(true); return }
    const sheet = dialog.current
    if (!sheet || sheet.open) return
    sheet.showModal()
    requestAnimationFrame(() => input.current?.focus())
  }, [floating])

  useEffect(() => {
    if (!floating || !enabled || !present || !dialog.current || dialog.current.open) return
    dialog.current.showModal()
    input.current?.focus({ preventScroll: true })
  }, [enabled, floating, present])

  useEffect(() => {
    if (!enabled) return
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat) return
      const target = event.target as HTMLElement | null
      const typing = target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      if ((event.key === 'k' && (event.ctrlKey || event.metaKey)) || (event.key === '/' && !typing)) { event.preventDefault(); open() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [enabled, open])

  useEffect(() => {
    if (!enabled || (floating && !present)) return
    const q = query.trim()
    if (q.length < 2) return
    setLoading(true)
    setError(false)
    const controller = new AbortController()
    const timer = setTimeout(() => {
      fetch(`/api/search?suggest=1&q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((response) => {
          if (!response.ok) throw new Error('Search request failed')
          return response.json()
        })
        .then((data) => { if (!controller.signal.aborted) setResults(Array.isArray(data?.results) ? data.results : []) })
        .catch(() => { if (!controller.signal.aborted) setError(true) })
        .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    }, 200)
    return () => { clearTimeout(timer); controller.abort() }
  }, [enabled, floating, present, query])

  useEffect(() => {
    if (!revealOption.current) return
    revealOption.current = false
    if (active >= 0 && dialog.current?.open) {
      document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [active, listId])

  if (!enabled) return null

  const close = () => dialog.current?.close()
  const onClose = () => {
    if (!floating) return
    setPresent(false)
    setQuery('')
    setResults([])
    setLoading(false)
    setError(false)
    setActive(-1)
  }
  const go = (href: string) => { close(); router.push(href) }
  const fullResults = `/search?q=${encodeURIComponent(query.trim())}`
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape' && floating) { event.preventDefault(); close() }
    else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && results.length) {
      event.preventDefault()
      revealOption.current = true
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive(index => index < 0 && step < 0 ? results.length - 1 : (index + step + results.length) % results.length)
    }
    else if (event.key === 'Enter') {
      event.preventDefault()
      if (active >= 0 && results[active]) go(results[active].url)
      else if (query.trim()) go(fullResults)
    }
  }

  const panel = (
      <dialog ref={dialog} id={dialogId} dir={dir} className={floating ? 'ss-dialog ss-dialog-floating' : 'ss-dialog'} aria-label={label} onClose={onClose} onClick={(e) => { if (e.target === dialog.current) close() }}>
        <div className="ss-box">
          {floating && <div className="ss-heading">
            <h2>{label}</h2>
            <button type="button" className="ss-close" onClick={close} aria-label={fa ? 'بستن' : 'Close'}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
            </button>
          </div>}
          <div className="ss-field">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>
            <input
              ref={input} type="search" dir={query.trim() ? 'auto' : dir} value={query} onChange={(e) => {
                const next = e.target.value
                setQuery(next)
                setResults([])
                setActive(-1)
                setError(false)
                setLoading(next.trim().length >= 2)
              }} onKeyDown={onKeyDown}
              placeholder={fa ? 'نرم‌افزار، بازی، فیلم، آهنگ، محصول…' : 'Software, games, films, music, products…'} aria-label={fa ? 'عبارت جست‌وجو' : 'Search query'} role="combobox" aria-expanded={results.length > 0}
              aria-controls={listId} aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined} autoComplete="off" enterKeyHint="search"
            />
            {!floating && <button type="button" className="ss-close" onClick={close} aria-label={fa ? 'بستن' : 'Close'}>Esc</button>}
          </div>
          <ul id={listId} role="listbox" className="ss-results" aria-label={suggestionsLabel} aria-busy={loading}>
            {results.map((item, index) => (
              <li key={item.url} role="presentation">
                <Link role="option" id={`${listId}-${index}`} aria-selected={index === active} href={item.url}
                  tabIndex={-1} onClick={close} className={index === active ? 'is-active' : ''} onMouseEnter={() => setActive(index)}>
                  {item.image ? <img src={item.image} alt="" loading="lazy" /> : <span className="ss-thumb" aria-hidden="true">{item.title.slice(0, 1)}</span>}
                  <span className="ss-text"><b dir="auto">{item.title}</b>{item.subtitle && <small dir="auto">{item.subtitle}</small>}</span>
                  <span className="ss-type">{TYPE_LABEL[item.type]?.[fa ? 0 : 1] || item.type}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="ss-foot" aria-live="polite">
            {query.trim().length >= 2 && !loading && !error && !results.length && <span>{fa ? 'نتیجه‌ای پیدا نشد. عبارت دیگری را امتحان کنید.' : 'No results. Try a different query.'}</span>}
            {loading && <span>{fa ? 'در حال جست‌وجو…' : 'Searching…'}</span>}
            {error && <span>{fa ? 'پیشنهادها بارگیری نشدند.' : 'Suggestions could not be loaded.'}</span>}
            {query.trim() && <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(fullResults)}>{fa ? 'نمایش همهٔ نتایج' : 'Show all results'}</button>}
          </div>
        </div>
      </dialog>
  )

  return (
    <>
      <button type="button" className={`ss-trigger ${className}`} onClick={open} aria-haspopup="dialog" aria-controls={floating && !present ? undefined : dialogId} aria-label={label} title={label}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>
        <span className="ss-trigger-label">{fa ? 'جست‌وجو' : 'Search'}</span>
        <kbd aria-hidden="true">/</kbd>
      </button>
      {floating ? present && createPortal(panel, document.body) : panel}
    </>
  )
}
