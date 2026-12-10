'use client'

import { useState, type ReactNode } from 'react'
import { DeskFilters } from '@/components/admin/DeskFilters'

export const ENABLED_FILTER = [['', 'همه'], ['enabled', 'فعال'], ['disabled', 'غیرفعال']] as const
export const AREA_SCOPE_FILTER = [['', 'همه'], ['areas', 'محدودهٔ تعریف‌شده'], ['places', 'شهر، استان یا مسیر عمومی']] as const

export function useShippingFilters<T extends Record<string, string>>(initial: T) {
  const [values, setValues] = useState(initial)
  const [editing, keepVisible] = useState('')
  const change = (key: keyof T) => (value: string) => {
    keepVisible('')
    setValues(current => ({ ...current, [key]: value }))
  }
  const reset = () => { setValues(initial); keepVisible('') }
  return { values, editing, keepVisible, change, reset }
}

export function ShippingFilters({ label, search, value, onSearch, count, children }: {
  label: string; search: string; value: string; onSearch: (value: string) => void; count: number; children: ReactNode
}) {
  return <DeskFilters label={label}>
    <label className="sa-field"><span>{search}</span><input type="search" className="input" value={value} maxLength={100} onChange={event => onSearch(event.target.value)} /></label>
    {children}
    <small className="sa-sub" role="status">{count.toLocaleString('fa-IR')} مورد</small>
  </DeskFilters>
}
