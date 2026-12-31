'use client'

import { useId, useState } from 'react'
import { DETAIL_SAMPLE_LABELS, type DetailOption } from '@/modules/site/domain/preview-samples'
import { useBuilderOptions } from './useBuilderOptions'
import './preview-sample.css'

type L = (en: string, fa: string) => string

function matchStatus(rows: DetailOption[] | null | undefined, surface: boolean, L: L) {
  if (rows === undefined) return L('Searching…', 'در حال جست‌وجو…')
  if (!rows) return L('Could not load samples.', 'دریافت نمونه‌ها ممکن نشد.')
  if (!rows.length) return L('No matching samples.', 'نمونه‌ای پیدا نشد.')
  if (surface && rows.length >= 40) return L('First 40 matches. Refine your search.', '۴۰ نتیجهٔ اول. جست‌وجو را دقیق‌تر کنید.')
  if (!surface && rows.length >= 16) return L('Refine your search for more samples.', 'برای نمونه‌های دیگر، جست‌وجو را دقیق‌تر کنید.')
  return L(`${rows.length} matches`, `${rows.length.toLocaleString('fa-IR')} نتیجه`)
}

export default function ScopedSampleFields({ pageId, type, options, selected, onChange, L }: {
  pageId: string
  type: keyof typeof DETAIL_SAMPLE_LABELS
  options: DetailOption[]
  selected?: DetailOption
  onChange: (selection?: DetailOption) => void
  L: L
}) {
  const id = useId()
  const [input, setInput] = useState('')
  const query = input.trim()
  const params = new URLSearchParams({ pageId, sampleQuery: query })
  const { rows, retry } = useBuilderOptions<DetailOption>(query ? '/api/admin/page-builder?' + params : null)
  const matches = query ? rows ?? [] : options
  const keep = selected && !matches.some(item => item.key === selected.key)
  const search = L('Search samples by name or slug', 'جست‌وجوی نمونه با نام یا نامک')

  const [en, fa] = DETAIL_SAMPLE_LABELS[type]
  return <div className="bld-preview-sample" data-preview-sample={type}>
    <label className="bld-sample-label" htmlFor={id}>{L(en, fa)}</label>
    <input className="input bld-sample-field" type="search" dir="auto" maxLength={80}
      aria-label={search} placeholder={search} value={input} onChange={event => setInput(event.currentTarget.value)} />
    <select id={id} className="select bld-sample-field" value={selected?.key ?? ''}
      onChange={event => onChange(matches.find(item => item.key === event.currentTarget.value))}>
      <option value="">{L('Automatic sample', 'نمونهٔ خودکار')}</option>
      {keep && <option value={selected.key}>{selected.title}</option>}
      {matches.map(item => <option key={item.key} value={item.key}>{item.title}</option>)}
    </select>
    <button className="btn btn-ghost btn-sm" type="button" data-sample-reset
      disabled={!input && !selected} onClick={() => { setInput(''); onChange() }}>{L('Reset sample', 'بازنشانی نمونه')}</button>
    <small role="status">{query ? matchStatus(rows, type === 'surface', L) : ''}</small>
    {query && rows === null && <button className="btn btn-ghost btn-sm" type="button" onClick={retry}>{L('Retry', 'تلاش دوباره')}</button>}
  </div>
}
