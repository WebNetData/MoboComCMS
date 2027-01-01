'use client'

import { useState } from 'react'
import { recordLabel } from './surface-labels'
import { useBuilderOptions } from '../builder/useBuilderOptions'
import { isMediaTerm, isSampleScope, surfaceCondition, type RecordSurface, type SampleScope } from '@/modules/site/domain/builder-surfaces'

type Row = { id: number; title: string; slug: string }

function pickerStatus(rows: Row[] | null | undefined, missing: boolean, surface: Props['surface'], L: (en: string, fa: string) => string) {
  if (rows === undefined) return L('Loading…', 'در حال دریافت…')
  if (!rows) return L('Could not load choices.', 'دریافت فهرست ممکن نشد.')
  if (missing && !isSampleScope(surface)) return L('This ID is outside the public list. Check the ID or select a result.', 'این شناسه در فهرست عمومی نیست. شناسه را بررسی یا یکی از نتایج را انتخاب کنید.')
  if (missing) return L('Choose a public item or remove this rule.', 'یک مورد عمومی انتخاب یا شرط را حذف کنید.')
  if (!rows.length) return L('No public matches.', 'مورد عمومی پیدا نشد.')
  const limit = surface === 'single-post' || surface === 'single-product' ? 16 : 40
  return rows.length >= limit ? L('Narrow the search for more choices.', 'برای یافتن گزینه‌های دیگر جست‌وجو کنید.') : ''
}

function scopeLabels(surface: SampleScope, L: (en: string, fa: string) => string) {
  switch (surface) {
    case 'studio':
    case 'browse-forum-studio':
    case 'studio-reviews':
      return [L('Studio', 'سازنده'), L('Search studios by name or ID', 'جست‌وجوی سازنده با نام یا شناسه')]
    case 'celebrity':
      return [L('Celebrity profile', 'پروفایل چهره'), L('Search celebrities by name or slug', 'جست‌وجوی نام یا نامک چهره')]
    case 'member-profile':
      return [L('Public member profile', 'پروفایل عمومی کاربر'), L('Search by name or username', 'جست‌وجو با نام یا نام کاربری')]
    case 'community-post':
      return [L('Public Community post', 'پست عمومی جامعه'), L('Search by post text or ID', 'جست‌وجو با متن یا شناسهٔ پست')]
    case 'prompt-template':
      return [L('Public prompt template', 'الگوی عمومی پرامپت'), L('Search by title or slug', 'جست‌وجو با عنوان یا نامک الگو')]
    case 'business-profile':
      return [L('Published business', 'کسب‌وکار منتشرشده'), L('Search by business name or domain', 'جست‌وجو با نام یا دامنهٔ کسب‌وکار')]
    case 'browse-music-language':
      return [L('Language or dialect', 'زبان یا گویش'), L('Search languages and dialects', 'جست‌وجوی زبان یا گویش')]
    case 'browse-games-franchise':
      return [L('Game franchise', 'مجموعهٔ بازی'), L('Search game franchises', 'جست‌وجوی مجموعهٔ بازی')]
    case 'browse-software-release':
      return [L('Software release', 'نسخهٔ نرم‌افزار'), L('Search by app name, slug, version or release ID', 'جست‌وجو با نام نرم‌افزار، نامک، نسخه یا شناسهٔ انتشار')]
    case 'browse-music-playlist':
      return [L('Public playlist', 'پلی‌لیست عمومی'), L('Search public playlists', 'جست‌وجوی پلی‌لیست عمومی')]
    case 'browse-forum-badge':
      return [L('Forum badge', 'نشان انجمن'), L('Search active badges', 'جست‌وجوی نشان‌های فعال')]
    case 'browse-forum-group':
      return [L('Public group', 'گروه عمومی'), L('Search public groups', 'جست‌وجوی گروه‌های عمومی')]
    case 'browse-forum-game':
      return [L('Game', 'بازی'), L('Search public games by title or slug', 'جست‌وجوی بازی عمومی با عنوان یا نامک')]
    case 'browse-forum-software':
      return [L('Software', 'نرم‌افزار'), L('Search public software by title or slug', 'جست‌وجوی نرم‌افزار عمومی با عنوان یا نامک')]
    case 'browse-forum-topic':
      return [L('Public topic', 'موضوع عمومی'), L('Search public topics by title or ID', 'جست‌وجوی موضوع‌های عمومی با عنوان یا شناسه')]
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
  surface: RecordSurface | 'single-post' | 'single-product'
  value: string
  onChange: (id: string) => void
  fa: boolean
  optional?: boolean
}

/** Keep the stored choice independent of search and of temporary request failures. */
export default function ForumScopePicker({ surface, value, onChange, fa, optional }: Props) {
  const [query, setQuery] = useState('')
  const titleOnly = surface === 'browse-forum-tag' || isMediaTerm(surface)
  const L = (en: string, persian: string) => fa ? persian : en
  const manual = !isSampleScope(surface)
  const invalid = manual && !!value && !surfaceCondition('entry:' + value)
  const params = new URLSearchParams({ browseScope: surface, q: query.trim(), selected: invalid ? '' : value }).toString()
  const { rows, retry } = useBuilderOptions<Row>('/api/admin/theme-templates?' + params)

  const label = manual ? recordLabel(surface, fa) : ''
  const [choice, search] = manual
    ? [label, L(`Search by title or slug · ${label}`, `جست‌وجوی عنوان یا نامک ${label}`)]
    : scopeLabels(surface, L)
  const missing = !!value && !rows?.some(row => String(row.id) === value)
  return <div className="tb-forum-picker" data-forum-picker={surface}>
    <input type="search" dir="auto" className="input" aria-label={search}
      placeholder={manual ? L('Search title or slug', 'جست‌وجوی عنوان یا نامک') : search}
      maxLength={80} value={query} onChange={event => setQuery(event.currentTarget.value)} />
    <select className="select" aria-label={choice} value={value} onChange={event => onChange(event.currentTarget.value)}>
      <option value="">{optional ? L('General default', 'پیش‌فرض عمومی') : choice}</option>
      {missing && <option value={value} disabled>{rows ? L('Unavailable', 'خارج از فهرست عمومی') : choice} · {value}</option>}
      {rows?.map(row => <option dir="auto" key={row.id} value={row.id}>
        {surface === 'browse-software-release' ? `${row.title} · #${row.id}`
          : titleOnly || (surface === 'browse-forum-topic' && row.title === row.slug) ? row.title : row.title + ' · ' + row.slug}
      </option>)}
    </select>
    {manual && <label className="tb-record-id">
      <span>{L(`${label} ID`, `شناسهٔ ${label}`)}</span>
      <input data-record-id={surface} type="number" min={1} max={999999999} className="input" dir="ltr"
        aria-invalid={invalid} value={value} onChange={event => onChange(event.currentTarget.value)} />
    </label>}
    <small role="status">{invalid ? L('Enter an ID from 1 to 999999999.', 'شناسه‌ای بین ۱ تا ۹۹۹۹۹۹۹۹۹ وارد کنید.') : pickerStatus(rows, missing, surface, L)}</small>
    {rows === null && <button type="button" className="btn btn-ghost btn-sm" onClick={retry}>
      {L('Retry', 'تلاش دوباره')}
    </button>}
  </div>
}
