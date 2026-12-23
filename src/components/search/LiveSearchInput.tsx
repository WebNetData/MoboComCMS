'use client'

import { useI18n } from '@/i18n/LocaleProvider'

import Link from '@/components/AppLink'
import { useRouter } from '@/platform/routing/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import { useModuleEnabled } from '@/extensions/client/ExtensionProvider'
import { directionOfLanguage, languageTag } from '@/i18n/language-direction'

type Suggestion = { type: string; title: string; subtitle: string; url: string; image: string }
const TYPE_LABEL: Record<string, string> = { software: 'نرم‌افزار', game: 'بازی', title: 'فیلم و سریال', album: 'آلبوم', track: 'آهنگ', artist: 'هنرمند', product: 'محصول', post: 'مقاله', thread: 'تالار', page: 'برگه', form: 'فرم', studio: 'استودیو', person: 'شخص', business: 'کسب‌وکار', prompt: 'پرامپت' }
const EMPTY: Suggestion[] = []

/** Item types a section's search box suggests, from the form's (internal) action path. */
export function searchTypesFor(action: string): string[] {
  const path = action.split('?')[0]
  if (path.startsWith('/cinema')) return ['title']
  if (path.startsWith('/music')) return ['track', 'album', 'artist']
  if (path.startsWith('/games')) return ['game']
  if (path.startsWith('/software')) return ['software']
  if (path.startsWith('/products') || path.startsWith('/shop')) return ['product']
  if (path.startsWith('/blog')) return ['post']
  if (path.startsWith('/forum')) return ['thread']
  return []
}

/**
 * Drop-in replacement for a section search `<input name="q">`: suggestions
 * appear while typing (AJAX, from /api/search), arrow keys move through them,
 * Enter opens the highlighted one — otherwise the surrounding form submits to
 * the section's full results page as before.
 */
export default function LiveSearchInput({ action, name = 'q', defaultValue = '', placeholder, types, className = '', inputClassName = '', maxLength = 120, autoFocus, searchLocale, inputLabel, describedBy }: {
  action: string; name?: string; defaultValue?: string; placeholder: string; types?: string[]; className?: string; inputClassName?: string; maxLength?: number; autoFocus?: boolean
  searchLocale?: string; inputLabel?: string; describedBy?: string
}) {
  const { dir, locale } = useI18n()
  const fa = locale === 'fa'
  const enabled = useModuleEnabled('search')
  const router = useRouter()
  const listId = useId()
  const wrap = useRef<HTMLSpanElement>(null)
  const [query, setQuery] = useState(defaultValue)
  const [loaded, setLoaded] = useState<{ url: string; results: Suggestion[] }>()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const only = (types ?? searchTypesFor(action)).join(',')
  const q = query.trim()
  const searchParams = new URLSearchParams({ suggest: '1', q })
  if (only) searchParams.set('types', only)
  if (searchLocale) searchParams.set('lang', searchLocale)
  const url = '/api/search?' + searchParams
  const showList = open && enabled && q.length >= 2
  const ready = loaded?.url === url
  const results = ready ? loaded.results : EMPTY
  const loading = showList && !ready
  const hasOptions = showList && results.length > 0
  const tag = searchLocale ? languageTag(searchLocale) : undefined

  useEffect(() => {
    if (!showList) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      fetch(url, { signal: controller.signal })
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null)
        .then((data) => {
          if (controller.signal.aborted) return
          setLoaded({ url, results: data?.results || EMPTY })
          setActive(-1)
        })
    }, 220)
    return () => { clearTimeout(timer); controller.abort() }
  }, [showList, url])

  // Close when focus or a click leaves the box.
  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent) => { if (!wrap.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showList || event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown' && results.length) { event.preventDefault(); setActive((i) => (i + 1) % results.length) }
    else if (event.key === 'ArrowUp' && results.length) { event.preventDefault(); setActive((i) => (i <= 0 ? results.length - 1 : i - 1)) }
    else if (event.key === 'Escape') { setOpen(false); setActive(-1) }
    else if (event.key === 'Enter' && active >= 0 && results[active]) { event.preventDefault(); setOpen(false); router.push(results[active].url) }
  }

  return <span ref={wrap} className={`ls-wrap ${className}`} dir={dir}>
    <input
      name={name} type="search" dir={q ? 'auto' : dir} value={query} maxLength={maxLength} placeholder={placeholder} aria-label={inputLabel || placeholder} className={inputClassName}
      autoComplete="off" enterKeyHint="search" autoFocus={autoFocus} role="combobox" aria-expanded={hasOptions} aria-controls={hasOptions ? listId : undefined} aria-autocomplete="list"
      aria-describedby={describedBy} aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
      onChange={(event) => { setQuery(event.target.value); setActive(-1); setOpen(true) }} onFocus={() => setOpen(true)} onKeyDown={onKeyDown}
      onBlur={(event) => { if (!wrap.current?.contains(event.relatedTarget as Node)) setOpen(false) }}
    />
    {showList && <span className="ls-panel">
      {hasOptions && <ul id={listId} role="listbox" className="ls-list" aria-label={fa ? 'پیشنهادها' : 'Suggestions'}>
        {results.map((item, index) => <li key={item.url} role="presentation">
          <Link href={item.url} id={`${listId}-${index}`} role="option" aria-selected={index === active} tabIndex={-1}
            className={index === active ? 'is-active' : ''} onMouseEnter={() => setActive(index)} onClick={() => setOpen(false)}>
            {item.image ? <img src={item.image} alt="" loading="lazy" /> : <span className="ls-thumb" aria-hidden="true">{item.title.slice(0, 1)}</span>}
            <span className="ls-text" lang={tag} dir={tag ? directionOfLanguage(tag) : undefined}><b>{item.title}</b>{item.subtitle && <small>{item.subtitle}</small>}</span>
            {!only.includes(',') && only ? null : <span className="ls-type">{fa ? TYPE_LABEL[item.type] || item.type : item.type}</span>}
          </Link>
        </li>)}
      </ul>}
      {!loading && !results.length && <span className="ls-empty" role="status">{fa ? 'چیزی پیدا نشد؛ عبارت دیگری امتحان کنید.' : 'No results. Try a different search.'}</span>}
      <span className="ls-foot">{loading ? <span role="status">{fa ? 'در حال جست‌وجو…' : 'Searching…'}</span> : <span />}<button type="submit" className="ls-all">{fa ? 'همهٔ نتایج' : 'All results for'} «<bdi>{query.trim()}</bdi>» {dir === 'rtl' ? '←' : '→'}</button></span>
    </span>}
  </span>
}
