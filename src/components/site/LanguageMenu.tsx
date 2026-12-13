'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { languageName } from '@/i18n/language-direction'
import { LanguageFlag, NATIVE_NAMES, PERSIAN_NAMES } from '@/plugins/google-translate/flags'

const name = (code: string) => NATIVE_NAMES[code] || NATIVE_NAMES[Intl.getCanonicalLocales(code)[0]] || languageName(code)
const fold = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').toLowerCase()

type Props = {
  indexes?: string[]
  current: string
  languages: string[]
  choose: (code: string) => void
  automatic?: string[]
  footer?: ReactNode
  suggestion?: ReactNode
}

export default function LanguageMenu({ current, languages, choose, indexes = [], automatic = [], footer, suggestion }: Props) {
  const panel = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const id = useId()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const indexLanguages = new Set(indexes)
  const fa = current === 'fa'
  const title = fa ? 'زبان سایت' : 'Site language'
  const search = languages.length > 6
  const filter = fold(query.trim())
  const auto = new Set(automatic)
  const visible = filter ? languages.filter(code =>
    fold([code, name(code), PERSIAN_NAMES[code], languageName(code, 'en')].join(' ')).includes(filter)) : languages

  const focusCode = visible.includes(current) ? current : visible[0]
  useEffect(() => {
    if (!open) return
    let frame = 0
    const position = () => {
      frame = 0
      const box = trigger.current?.getBoundingClientRect()
      const menu = panel.current
      if (!box || !menu) return
      const x = document.dir === 'rtl' ? box.left : box.right - menu.offsetWidth
      menu.style.left = Math.max(12, Math.min(x, innerWidth - menu.offsetWidth - 12)) + 'px'
      const top = Math.max(12, Math.min(box.bottom + 10, innerHeight - 230))
      menu.style.top = top + 'px'
      menu.style.maxHeight = 'calc(100dvh - ' + (top + 12) + 'px)'
    }
    position()
    panel.current?.querySelector<HTMLElement>('[aria-selected=true]')?.focus({ preventScroll: true })
    const schedule = () => { if (!frame) frame = requestAnimationFrame(position) }
    window.addEventListener('resize', schedule)
    window.addEventListener('scroll', schedule, { passive: true })
    return () => {
      window.removeEventListener('resize', schedule)
      window.removeEventListener('scroll', schedule)
      cancelAnimationFrame(frame)
    }
  }, [open])

  function move(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      panel.current?.hidePopover()
      trigger.current?.focus()
      return
    }
    const options = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('[role=option]') || [])
    const at = options.indexOf(document.activeElement as HTMLButtonElement)
    if (at < 0 && event.key !== 'ArrowDown') return
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: options.length - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    if (next < 0 && search) panel.current?.querySelector('input')?.focus()
    else options[next]?.focus()
  }

  return <div className="mc-lang notranslate" translate="no">
    <button ref={trigger} className="mc-lang-button" type="button" popoverTarget={id} aria-expanded={open}
      aria-haspopup="dialog" aria-controls={id} aria-label={title + ' · ' + name(current)}>
      <LanguageFlag code={current} className="mc-lang-flag" />
      <bdi className="mc-lang-code" lang={current}>{name(current)}</bdi>
      <svg className="mc-lang-caret" aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
    </button>
    <div ref={panel} id={id} popover="auto" role="dialog" aria-label={title} className="mc-lang-panel"
      onToggle={event => {
        const shown = event.currentTarget.matches(':popover-open')
        setOpen(shown)
        if (!shown) setQuery('')
      }} onKeyDown={move}>
      <div className="mc-lang-head"><b>{title}</b>
        <button type="button" aria-label={fa ? 'بستن' : 'Close'} popoverTarget={id} popoverTargetAction="hide">
          <svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m6 6 12 12M6 18 18 6"/></svg>
        </button>
      </div>
      {search && <input type="search" value={query} aria-label={fa ? 'جست‌وجوی زبان' : 'Search languages'}
        placeholder={fa ? 'جست‌وجوی زبان…' : 'Search languages…'} onChange={event => setQuery(event.target.value)} />}
      <div className="mc-lang-list" role="listbox" aria-label={title}>
        {visible.map(code => <button key={code} type="button" role="option" aria-selected={current === code}
          className="mc-lang-option" lang={code} tabIndex={code === focusCode ? 0 : -1}
          onClick={() => { panel.current?.hidePopover(); choose(code) }}>
          <LanguageFlag code={code} className="mc-lang-option-flag" />
          <bdi>{name(code)}</bdi>
          {indexLanguages.has(code) && <small lang={fa ? 'fa' : 'en'}>{fa ? 'فهرست' : 'Index'}</small>}
          {auto.has(code) && <small lang={fa ? 'fa' : 'en'}>{fa ? 'خودکار' : 'Auto'}</small>}
          {current === code && <svg className="mc-lang-check" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4.5 4.5L19 7"/></svg>}
        </button>)}
      </div>
      {!visible.length && <p role="status">{fa ? 'زبانی پیدا نشد' : 'No languages found'}</p>}
      {footer}
    </div>
    {!open && suggestion}
  </div>
}
