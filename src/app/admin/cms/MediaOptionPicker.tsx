'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import {
  type MediaOption,
  type MediaOptionPage,
  type MediaOptionSource,
} from '@/modules/media/domain/admin-options'

import { fetchMediaOptions } from './media-options'

type Props = {
  source: MediaOptionSource
  label: string
  fa: boolean
  placeholder?: string
  initial?: MediaOptionPage
  selected?: MediaOption
  taken?: readonly string[]
  onPick: (option: MediaOption) => void
  onClear?: () => void
}

export default function MediaOptionPicker({ source, label, fa, placeholder, initial, selected, taken = [], onPick, onClear }: Props) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [retry, setRetry] = useState(0)
  const [response, setResponse] = useState<{ key: string; data: MediaOptionPage | null }>()
  const text = query.trim()
  const first = !text && page === 1 ? initial : undefined
  const key = JSON.stringify([source, text, page, retry])

  useEffect(() => {
    if (!open || first) return
    const abort = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const data = await fetchMediaOptions(source, { q: text, page }, abort.signal)
        if (!abort.signal.aborted) setResponse({ key, data })
      } catch {
        if (!abort.signal.aborted) setResponse({ key, data: null })
      }
    }, 240)
    return () => { clearTimeout(timer); abort.abort() }
  }, [open, first, source, text, page, key])

  const result = first ?? (response?.key === key ? response.data : undefined)
  const excluded = new Set(taken)
  const choices = (result?.rows || []).filter(option => option.value !== selected?.value && !excluded.has(option.value))
  const current = choices[active]
  const say = (persian: string, english: string) => fa ? persian : english
  const searchLabel = say(`جست‌وجوی ${label}`, `Search ${label}`)
  const hide = () => { setOpen(false); setActive(-1) }
  const pick = (option: MediaOption) => {
    onPick(option)
    setQuery('')
    setPage(1)
    hide()
  }
  const goTo = (number: number) => {
    setPage(number)
    setActive(-1)
    input.current?.focus()
  }

  function keyboard(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      hide()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      if (choices.length) {
        const step = event.key === 'ArrowDown' ? 1 : -1
        const next = active < 0 && step === -1 ? choices.length - 1 : (active + step + choices.length) % choices.length
        setActive(next)
        document.getElementById(`${id}-option-${next}`)?.scrollIntoView({ block: 'nearest' })
      }
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (open && current) pick(current)
    }
  }

  const status = result === undefined ? say('در حال جست‌وجو…', 'Searching…')
    : result === null ? say('گزینه‌ها بارگیری نشدند.', 'Could not load choices.')
    : !choices.length ? say('گزینه‌ای برای انتخاب نیست.', 'No choices available.')
    : ''

  return <div className="mx-people" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) hide() }}>
    {selected && <ul className="mx-people-chips" aria-label={label}><li>
      <bdi>{selected.label}</bdi>
      {onClear && <button type="button" aria-label={say(`حذف ${selected.label}`, `Remove ${selected.label}`)} onClick={onClear}>×</button>}
    </li></ul>}
    <div className="mx-people-search">
      <input ref={input} className="input" type="text" role="combobox" aria-label={searchLabel} aria-autocomplete="list" aria-expanded={open}
        aria-controls={open ? id + '-list' : undefined} aria-activedescendant={open && current ? `${id}-option-${active}` : undefined}
        autoComplete="off" dir="auto" maxLength={150} value={query} placeholder={placeholder || searchLabel}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={keyboard}
        onChange={event => { setQuery(event.target.value); setOpen(true); setPage(1); setActive(-1) }} />
      {open && <div className="mx-people-menu">
        <ul id={id + '-list'} role="listbox" aria-label={label} aria-busy={result === undefined}>
          {choices.map((option, index) => <li key={option.value} id={`${id}-option-${index}`} role="option"
            aria-selected={active === index} className={active === index ? 'is-active' : undefined}
            onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => pick(option)}>
            <span className="mx-people-option"><b dir="auto">{option.label}</b></span>
          </li>)}
        </ul>
        {status && <p className="mx-people-note" role="status">{status}</p>}
        {(page > 1 || result?.hasMore || result === null) && <div className="mx-people-note flex gap-2 flex-wrap">
          {result === null && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setRetry(retry + 1); input.current?.focus() }}>{say('تلاش دوباره', 'Retry')}</button>}
          {page > 1 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => goTo(page - 1)}>{say('قبلی', 'Previous')}</button>}
          {result?.hasMore && <button type="button" className="btn btn-ghost btn-sm" onClick={() => goTo(page + 1)}>{say('بعدی', 'Next')}</button>}
        </div>}
      </div>}
    </div>
  </div>
}
