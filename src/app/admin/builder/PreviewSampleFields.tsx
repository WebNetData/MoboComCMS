'use client'

import { useId, useState } from 'react'
import { DETAIL_SAMPLE_LABELS, SEARCH_START_SAMPLE, searchSampleText, searchSampleValue, type ArchiveOption, type DetailOption } from '@/modules/site/domain/preview-samples'
import './preview-sample.css'

const labels = {
  ...DETAIL_SAMPLE_LABELS,
  archive: ['Sample archive', 'نمونهٔ بایگانی'],
  browse: ['Sample search', 'جست‌وجوی نمونه'],
  search: ['Sample search', 'عبارت نمونهٔ جست‌وجو'],
} as const

type Props = {
  value: string
  onChange: (value: string) => void
  L: (en: string, fa: string) => string
} & (
  | { type: 'archive'; options: ArchiveOption[] }
  | { type: 'search'; options: ArchiveOption[] }
  | { type: 'browse'; options: ArchiveOption[] }
  | { type: 'surface' | 'single-post' | 'single-product'; options: DetailOption[] }
)

export default function PreviewSampleFields({ type, options, value, onChange, L }: Props) {
  const [draft, setDraft] = useState<{ value: string; text: string } | null>(null)
  const id = useId()
  const search = type === 'search' || type === 'browse'
  const start = type === 'search' && value === SEARCH_START_SAMPLE
  const text = draft?.value === value ? draft.text : type === 'search' ? searchSampleText(value) : value
  const next = type === 'search' ? searchSampleValue(text) : text.trim()
  const unchanged = next === value || (start && !next)
  const active = options.some(option => option.key === value) ? value : ''
  const [en, fa] = labels[type]
  const apply = () => {
    setDraft(null)
    if (!unchanged) onChange(next)
  }
  const reset = () => {
    setDraft(null)
    if (value) onChange('')
  }
  return <div className="bld-preview-sample" data-preview-sample={type}>
    <label className="bld-sample-label" htmlFor={id}>{L(en, fa)}</label>
    {!search ? <select id={id} className="select bld-sample-field" value={active} onChange={event => onChange(event.currentTarget.value)}>
      <option value="">{L('Automatic sample', 'نمونهٔ خودکار')}</option>
      {type !== 'archive' ? options.map(option =>
        <option key={option.key} value={option.key}>{option.title}</option>) : (['blog', 'shop'] as const).map(section => {
        const group = options.filter(option => option.section === section)
        if (!group.length) return null
        return <optgroup key={section} label={section === 'blog' ? L('Magazine', 'مجله') : L('Store', 'فروشگاه')}>
          {group.map(option => <option key={option.key} value={option.key}>{L(option.en, option.fa)}</option>)}
        </optgroup>
      })}
    </select> : <input id={id} className="input bld-sample-field" type="search" dir="auto" maxLength={80}
      value={text} placeholder={start ? L('Before searching', 'پیش از جست‌وجو') : type === 'browse' ? L('All results', 'همهٔ نتایج') : L('Automatic · موبوکام', 'خودکار · موبوکام')}
      onChange={event => setDraft({ value, text: event.currentTarget.value })}
      onKeyDown={event => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          event.preventDefault()
          apply()
        }
      }} />}
    <div className="bld-sample-actions">
      {search && <button className="btn btn-ghost btn-sm" type="button" data-sample-apply
        disabled={unchanged} onClick={apply}>{L('Apply', 'اعمال')}</button>}
      {type === 'search' && <button className="btn btn-ghost btn-sm" type="button" data-sample-start
        aria-pressed={start} disabled={start && !text} onClick={() => { setDraft(null); onChange(SEARCH_START_SAMPLE) }}>
        {L('Before searching', 'پیش از جست‌وجو')}
      </button>}
      <button className="btn btn-ghost btn-sm" type="button" data-sample-reset
        disabled={!value && (!search || !text)} onClick={reset}>{L('Reset sample', 'بازنشانی نمونه')}</button>
    </div>
  </div>
}
