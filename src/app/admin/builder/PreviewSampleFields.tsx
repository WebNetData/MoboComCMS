'use client'

import { useId, useState } from 'react'
import './preview-sample.css'

type Props = {
  type: 'archive' | 'search'
  options: { key: string; fa: string; en: string; section: 'blog' | 'shop' }[]
  value: string
  onChange: (value: string) => void
  L: (en: string, fa: string) => string
}

export default function PreviewSampleFields({ type, options, value, onChange, L }: Props) {
  const [draft, setDraft] = useState<{ value: string; text: string } | null>(null)
  const id = useId()
  const archive = type === 'archive'
  const text = draft?.value === value ? draft.text : value
  const active = archive ? options.find(option => option.key === value)?.key ?? '' : value
  const label = archive ? L('Sample archive', 'نمونهٔ بایگانی') : L('Sample search', 'عبارت نمونهٔ جست‌وجو')
  const apply = () => {
    setDraft(null)
    if (text.trim() !== value) onChange(text.trim())
  }
  const reset = () => {
    setDraft(null)
    if (value) onChange('')
  }
  return <div className="bld-preview-sample" data-preview-sample={type}>
    <label className="bld-sample-label" htmlFor={id}>{label}</label>
    {archive ? <select id={id} className="select bld-sample-field" value={active} onChange={event => onChange(event.currentTarget.value)}>
      <option value="">{L('Automatic sample', 'نمونهٔ خودکار')}</option>
      {(['blog', 'shop'] as const).map(section => {
        const group = options.filter(option => option.section === section)
        if (!group.length) return null
        return <optgroup key={section} label={section === 'blog' ? L('Magazine', 'مجله') : L('Store', 'فروشگاه')}>
          {group.map(option => <option key={option.key} value={option.key}>{L(option.en, option.fa)}</option>)}
        </optgroup>
      })}
    </select> : <input id={id} className="input bld-sample-field" type="search" dir="auto" maxLength={80}
      value={text} placeholder={L('Automatic · موبوکام', 'خودکار · موبوکام')}
      onChange={event => setDraft({ value, text: event.currentTarget.value })}
      onKeyDown={event => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          event.preventDefault()
          apply()
        }
      }} />}
    <div className="bld-sample-actions">
      {!archive && <button className="btn btn-ghost btn-sm" type="button" data-sample-apply
        disabled={text.trim() === value} onClick={apply}>{L('Apply', 'اعمال')}</button>}
      <button className="btn btn-ghost btn-sm" type="button" data-sample-reset
        disabled={archive ? !value : !value && !text} onClick={reset}>{L('Reset sample', 'بازنشانی نمونه')}</button>
    </div>
  </div>
}
