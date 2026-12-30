'use client'

import { useState } from 'react'
import { useBuilderOptions } from '../builder/useBuilderOptions'
import { isMediaTerm, type SampleScope } from '@/modules/site/domain/builder-surfaces'

type Row = { id: number; title: string; slug: string }
function pickerStatus(rows: Row[] | null | undefined, missing: boolean, L: (en: string, fa: string) => string) {
  if (rows === undefined) return L('Loading…', 'در حال دریافت…')
  if (!rows) return L('Could not load choices.', 'دریافت فهرست ممکن نشد.')
  if (missing) return L('Choose a public item or remove this rule.', 'یک مورد عمومی انتخاب یا شرط را حذف کنید.')
  if (!rows.length) return L('No public matches.', 'مورد عمومی پیدا نشد.')
  return rows.length >= 40 ? L('Narrow the search for more choices.', 'برای یافتن گزینه‌های دیگر جست‌وجو کنید.') : ''
}

function scopeLabels(surface: SampleScope, L: (en: string, fa: string) => string) {
  switch (surface) {
    case 'studio':
    case 'studio-reviews':
      return [L('Studio', 'سازنده'), L('Search studios by name or ID', 'جست‌وجوی سازنده با نام یا شناسه')]
    case 'celebrity':
      return [L('Celebrity profile', 'پروفایل چهره'), L('Search celebrities by name or slug', 'جست‌وجوی نام یا نامک چهره')]
    case 'browse-music-language':
      return [L('Language or dialect', 'زبان یا گویش'), L('Search languages and dialects', 'جست‌وجوی زبان یا گویش')]
    case 'browse-games-franchise':
      return [L('Game franchise', 'مجموعهٔ بازی'), L('Search game franchises', 'جست‌وجوی مجموعهٔ بازی')]
    case 'browse-music-playlist':
      return [L('Public playlist', 'پلی‌لیست عمومی'), L('Search public playlists', 'جست‌وجوی پلی‌لیست عمومی')]
    case 'browse-forum-tag':
      return [L('Forum tag', 'برچسب انجمن'), L('Search public tags', 'جست‌وجوی برچسب عمومی')]
    default:
      return [
        isMediaTerm(surface) ? L('Section category', 'دستهٔ بخش') : L('Forum category', 'دستهٔ انجمن'),
        L('Search by name or slug', 'جست‌وجوی نام یا نامک دسته'),
      ]
  }
}

type Props = {
  surface: SampleScope
  value: string
  onChange: (id: string) => void
  fa: boolean
  optional?: boolean
}

/** Keep the stored choice independent of search and of temporary request failures. */
export default function ForumScopePicker({ surface, value, onChange, fa, optional }: Props) {
  const [query, setQuery] = useState('')
  const tag = surface === 'browse-forum-tag'
  const L = (en: string, persian: string) => fa ? persian : en
  const params = new URLSearchParams({ browseScope: surface, q: query.trim(), selected: value }).toString()
  const { rows, retry } = useBuilderOptions<Row>('/api/admin/theme-templates?' + params)

  const [label, search] = scopeLabels(surface, L)
  const missing = !!value && !rows?.some(row => String(row.id) === value)
  return <div className="tb-forum-picker" data-forum-picker={surface}>
    <input type="search" dir="auto" className="input" aria-label={search} placeholder={search}
      maxLength={80} value={query} onChange={event => setQuery(event.currentTarget.value)} />
    <select className="select" aria-label={label} value={value} onChange={event => onChange(event.currentTarget.value)}>
      <option value="">{optional ? L('General default', 'پیش‌فرض عمومی') : label}</option>
      {missing && <option value={value} disabled>{rows ? L('Unavailable', 'خارج از فهرست عمومی') : label} · {value}</option>}
      {rows?.map(row => <option dir="auto" key={row.id} value={row.id}>
        {tag || isMediaTerm(surface) ? row.title : row.title + ' · ' + row.slug}
      </option>)}
    </select>
    <small role="status">{pickerStatus(rows, missing, L)}</small>
    {rows === null && <button type="button" className="btn btn-ghost btn-sm" onClick={retry}>
      {L('Retry', 'تلاش دوباره')}
    </button>}
  </div>
}
