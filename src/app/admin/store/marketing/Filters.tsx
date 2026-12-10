'use client'

import { useState, type ReactNode } from 'react'
import { DeskFilters } from '@/components/admin/DeskFilters'
import { fa } from '../shared'

export const DAYS = [['', 'همه'], ['7', '۷ روز اخیر'], ['30', '۳۰ روز اخیر'], ['90', '۹۰ روز اخیر']] as const
export const ORDER = [['', 'تازه‌ترین ثبت'], ['oldest', 'قدیمی‌ترین ثبت']] as const

export function useMarketingFilters<T extends Record<string, string>>(initial: T) {
  const [values, setValues] = useState(initial)
  const [page, setPage] = useState(1)
  const change = (key: keyof T) => (value: string) => {
    setPage(1)
    setValues(current => ({ ...current, [key]: value }))
  }
  return { values, page, setPage, change }
}

export function MarketingFilters({ label, search, value, onSearch, count, children }: {
  label: string; search: string; value: string; onSearch: (value: string) => void; count?: number; children: ReactNode
}) {
  const [draft, setDraft] = useState(value)
  return <DeskFilters label={label} onSubmit={event => { event.preventDefault(); onSearch(draft) }}>
    <label className="sa-field"><span>{search}</span><input type="search" className="input" value={draft} maxLength={100} onChange={event => setDraft(event.target.value)} /></label>
    <button type="submit" className="btn btn-primary">جست‌وجو</button>
    {children}
    {count !== undefined && <small className="sa-sub" role="status">{fa(count)} نتیجه</small>}
  </DeskFilters>
}
