'use client'

import { useRef, useState } from 'react'
import { feedTagIds, MAX_FEED_TAGS } from '@/modules/site/domain/builder-tags'
import './journal-tags.css'

type L = (en: string, fa: string) => string
type Category = { id: number; name: string; nameEn?: string }
type Props = {
  tags: string
  tagMode: string
  onTags: (value: string) => void
  onMode: (value: string) => void
  L: L
  categories: Category[]
}

const normalize = (text: string) => text.trim().toLocaleLowerCase().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, '')

function TagPicker({ ids, categories, onChange, L }: {
  ids: number[]
  categories: Category[]
  onChange: (ids: number[]) => void
  L: L
}) {
  const [search, setSearch] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const locale = L('en-US', 'fa-IR')
  const number = (value: number) => value.toLocaleString(locale)
  const labels = new Map(categories.map(category => [category.id,
    L(category.nameEn || category.name, category.name || category.nameEn || ''),
  ]))
  const label = (id: number) => labels.get(id) || L(`Unavailable tag (${number(id)})`, `برچسب در دسترس نیست (${number(id)})`)
  const term = normalize(search)
  const matches = categories.filter(category => !term ||
    normalize(category.name).includes(term) || normalize(category.nameEn || '').includes(term))
  const selectedIds = new Set(ids)
  const full = ids.length >= MAX_FEED_TAGS

  return <div className="bld-journal-tag-picker">
    <label className="bld-field">
      <span>{L('Search tags', 'جست‌وجوی برچسب‌ها')}</span>
      <input ref={input} className="input" type="search" dir="auto" value={search} maxLength={80} data-journal-tag-search=""
        onChange={event => setSearch(event.currentTarget.value)}
        onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.preventDefault() }} />
    </label>
    {ids.length > 0 && <ul className="bld-journal-tag-selected" aria-label={L('Selected tags', 'برچسب‌های انتخاب‌شده')}>
      {ids.map(id => <li key={id}>
        <bdi>{label(id)}</bdi>
        <button type="button" className="btn btn-ghost btn-sm" data-journal-tag-remove={id}
          aria-label={L('Remove ', 'حذف ') + label(id)} onClick={() => {
            input.current?.focus()
            onChange(ids.filter(value => value !== id))
          }}>{L('Remove', 'حذف')}</button>
      </li>)}
    </ul>}
    <p className="muted" role="status">{full
      ? L('Tag limit reached. Remove one to add another.', 'به سقف انتخاب رسیدید. برای افزودن برچسب دیگر، یکی را حذف کنید.')
      : L(`${number(ids.length)} of ${number(MAX_FEED_TAGS)} tags selected`, `${number(ids.length)} از ${number(MAX_FEED_TAGS)} برچسب انتخاب شده`)}</p>
    {matches.length > 0 ? <ul className="bld-journal-tag-results" aria-label={L('Available tags', 'برچسب‌های موجود')}>
      {matches.map(category => {
        const selected = selectedIds.has(category.id)
        return <li key={category.id}>
          <label className="bld-journal-tag-option">
            <input type="checkbox" data-journal-tag-option={category.id} checked={selected} disabled={full && !selected}
              onChange={event => onChange(event.currentTarget.checked
                ? [...ids, category.id].sort((a, b) => a - b)
                : ids.filter(id => id !== category.id))} />
            <bdi>{label(category.id)}</bdi>
          </label>
        </li>
      })}
    </ul> : <p role="status">{L('No tags found.', 'برچسبی پیدا نشد.')}</p>}
    {ids.length > 0 && <div className="bld-journal-tag-actions">
      <button type="button" className="btn btn-ghost btn-sm" data-journal-tag-clear=""
        onClick={() => { input.current?.focus(); onChange([]) }}>{L('Clear selection', 'پاک کردن انتخاب‌ها')}</button>
    </div>}
  </div>
}

function tagScope(tags: string, choosingFrom: string | null) {
  const ids = feedTagIds(tags)
  const current = tags === '@current'
  const invalid = !current && !!tags && !ids.length
  const choosing = choosingFrom === tags
  const scope = choosing || ids.length ? 'choose' : invalid ? 'missing' : current ? 'current' : 'all'
  return { ids, current, invalid, choosing, scope }
}

export default function JournalTags({ tags, tagMode, categories, onTags, onMode, L }: Props) {
  const [choosingFrom, setChoosingFrom] = useState<string | null>(null)
  const { ids, current, invalid, choosing, scope } = tagScope(tags, choosingFrom)
  const mode = tagMode === 'all' || tagMode === 'exclude' ? tagMode : 'any'

  return <fieldset className="bld-journal-tags">
    <legend>{L('Tags', 'برچسب‌ها')}</legend>
    <label className="bld-field">
      <span>{L('Tag filter', 'فیلتر برچسب')}</span>
      <select className="select" data-journal-tag-scope="" value={scope} onChange={event => {
        const next = event.currentTarget.value
        setChoosingFrom(next === 'choose' ? tags : null)
        if (next === 'current') onTags('@current')
        else if (next === 'all') onTags('')
      }}>
        <option value="all">{L('No tag filter', 'بدون فیلتر برچسب')}</option>
        <option value="current">{L('Current article’s tags', 'برچسب‌های مقالهٔ فعلی')}</option>
        <option value="choose">{L('Choose tags', 'انتخاب برچسب‌ها')}</option>
        {invalid && <option disabled value="missing">{L('Unavailable selection', 'انتخاب در دسترس نیست')}</option>}
      </select>
    </label>
    {scope === 'current' && <p className="muted">{L(
      'Uses the tags of the article being viewed. Pages without an article or with an untagged article show no results.',
      'از برچسب‌های مقاله‌ای که در حال نمایش است استفاده می‌کند. در صفحه‌ای بدون مقاله یا با مقالهٔ بدون برچسب، نتیجه‌ای نمایش داده نمی‌شود.',
    )}</p>}
    {scope === 'missing' && <div className="bld-journal-tag-actions">
      <p role="alert">{L('The saved tag selection is invalid.', 'انتخاب ذخیره‌شدهٔ برچسب‌ها معتبر نیست.')}</p>
      <button type="button" className="btn btn-ghost btn-sm" data-journal-tag-clear=""
        onClick={() => { setChoosingFrom(null); onTags('') }}>{L('Clear tag filter', 'پاک کردن فیلتر برچسب')}</button>
    </div>}
    {choosing && !tags && <p className="muted">{L(
      'No tag filter applies until you select a tag.',
      'تا برچسبی انتخاب نکنید، فهرست بر اساس برچسب محدود نمی‌شود.',
    )}</p>}
    {choosing && (current || invalid) && <p className="muted">{L(
      'Select a tag to replace the saved filter.',
      'برای جایگزینی فیلتر ذخیره‌شده، یک برچسب انتخاب کنید.',
    )}</p>}
    {scope === 'choose' && <TagPicker ids={ids} categories={categories} L={L} onChange={next => {
      setChoosingFrom(next.length ? null : '')
      onTags(next.join(','))
    }} />}
    {(scope === 'current' || ids.length > 0) && <label className="bld-field">
      <span>{L('Tag matching', 'روش تطبیق برچسب‌ها')}</span>
      <select className="select" data-journal-tag-mode="" value={mode} onChange={event => onMode(event.currentTarget.value)}>
        <option value="any">{L('At least one', 'حداقل یکی از برچسب‌ها')}</option>
        <option value="all">{L('All selected tags', 'همهٔ برچسب‌ها')}</option>
        <option value="exclude">{L('None of these tags', 'هیچ‌کدام از برچسب‌ها')}</option>
      </select>
    </label>}
  </fieldset>
}
