'use client'

import { useId, useRef } from 'react'
import { discoveryTerms } from './discovery-search'
import './builder-discovery.css'

type L = (en: string, fa: string) => string

const resultNumber = { fa: new Intl.NumberFormat('fa-IR'), en: new Intl.NumberFormat('en-US') }

export function BuilderDiscovery({ label, query, onQuery, count, pending, L }: {
  label: string
  query: string
  onQuery: (value: string) => void
  count: number
  pending?: boolean
  L: L
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const clear = () => {
    onQuery('')
    input.current?.focus()
  }
  const formattedCount = resultNumber[L('en', 'fa') === 'fa' ? 'fa' : 'en'].format(count)
  const results = count === 1 ? L('1 result', '۱ نتیجه') : L(`${formattedCount} results`, `${formattedCount} نتیجه`)
  return <div className="bld-discovery">
    <label htmlFor={id}>{label}</label>
    <div className="bld-discovery-row">
      <input ref={input} id={id} type="search" dir="auto" className="input" value={query} autoComplete="off"
        onChange={event => onQuery(event.target.value)}
        onKeyDown={event => {
          if (event.key !== 'Escape' || !query) return
          event.preventDefault()
          event.stopPropagation()
          clear()
        }} />
      {query && <button className="btn btn-ghost btn-sm" type="button" onClick={clear}>{L('Clear', 'پاک‌کردن')}</button>}
    </div>
    <p className="muted text-sm" role="status">{pending
      ? L('Loading templates…', 'در حال بارگذاری قالب‌ها…')
      : count === 0 && discoveryTerms(query).length
        ? L('No results. Try a different name or category.', 'نتیجه‌ای پیدا نشد. نام یا دستهٔ دیگری را امتحان کنید.')
        : results}</p>
  </div>
}
