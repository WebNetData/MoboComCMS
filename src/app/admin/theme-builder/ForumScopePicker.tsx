'use client'

import { useEffect, useState } from 'react'
import { isMediaCategory, type ScopedBrowse } from '@/modules/site/domain/builder-surfaces'

type Row = { id: number; title: string; slug: string }
function pickerStatus(rows: Row[] | null | undefined, missing: boolean, L: (en: string, fa: string) => string) {
  if (rows === undefined) return L('Loading…', 'در حال دریافت…')
  if (!rows) return L('Could not load choices.', 'دریافت فهرست ممکن نشد.')
  if (missing) return L('Choose a public item or remove this rule.', 'یک مورد عمومی انتخاب یا شرط را حذف کنید.')
  if (!rows.length) return L('No public matches.', 'مورد عمومی پیدا نشد.')
  return rows.length >= 40 ? L('Narrow the search for more choices.', 'برای یافتن گزینه‌های دیگر جست‌وجو کنید.') : ''
}

type Props = {
  surface: ScopedBrowse
  value: string
  onChange: (id: string) => void
  fa: boolean
  optional?: boolean
}

/** Keep the stored choice independent of search and of temporary request failures. */
export default function ForumScopePicker({ surface, value, onChange, fa, optional }: Props) {
  const [query, setQuery] = useState('')
  const [attempt, retry] = useState(0)
  const [result, setResult] = useState<{ key: string; rows: Row[] | null }>()
  const tag = surface === 'browse-forum-tag'
  const L = (en: string, persian: string) => fa ? persian : en
  const params = new URLSearchParams({ browseScope: surface, q: query.trim(), selected: value }).toString()
  const key = attempt + ':' + params
  const rows = result?.key === key ? result.rows : undefined
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/admin/theme-templates?' + params, { cache: 'no-store', signal: controller.signal })
        if (!response.ok) throw new Error()
        const { options } = await response.json()
        if (!Array.isArray(options)) throw new Error()
        if (!controller.signal.aborted) setResult({ key, rows: options })
      } catch {
        if (!controller.signal.aborted) setResult({ key, rows: null })
      }
    }, 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [key, params])

  const label = isMediaCategory(surface) ? L('Section category', 'دستهٔ بخش') : tag ? L('Forum tag', 'برچسب انجمن') : L('Forum category', 'دستهٔ انجمن')
  const search = tag ? L('Search public tags', 'جست‌وجوی برچسب عمومی') : L('Search by name or slug', 'جست‌وجوی نام یا نامک دسته')
  const missing = !!value && !rows?.some(row => String(row.id) === value)
  return <div className="tb-forum-picker" data-forum-picker={surface}>
    <input type="search" dir="auto" className="input" aria-label={search} placeholder={search}
      maxLength={80} value={query} onChange={event => setQuery(event.currentTarget.value)} />
    <select className="select" aria-label={label} value={value} onChange={event => onChange(event.currentTarget.value)}>
      <option value="">{optional ? L('General default', 'پیش‌فرض عمومی') : label}</option>
      {missing && <option value={value} disabled>{rows ? L('Unavailable', 'خارج از فهرست عمومی') : label} · {value}</option>}
      {rows?.map(row => <option dir="auto" key={row.id} value={row.id}>
        {tag || isMediaCategory(surface) ? row.title : row.title + ' · ' + row.slug}
      </option>)}
    </select>
    <small role="status">{pickerStatus(rows, missing, L)}</small>
    {rows === null && <button type="button" className="btn btn-ghost btn-sm" onClick={() => retry(n => n + 1)}>
      {L('Retry', 'تلاش دوباره')}
    </button>}
  </div>
}
