'use client'

import dynamic from 'next/dynamic'
import { useState } from 'react'
import { useBuilderOptions } from './useBuilderOptions'
import FormFieldAppearance from './FormFieldAppearance'
import './form-picker.css'

const ComposeForm = dynamic(() => import('../forms/ComposeForm'), {
  loading: () => <span role="status">در حال آماده‌سازی فرم‌ساز…</span>,
})

type Choice = { id: number; title: string; slug: string; published: boolean; fields?: { id: string; label: string }[] }
type Props = { value: string; L: (en: string, fa: string) => string; onChange: (slug: string) => void
  fieldStyles?: string; onFields: (value: string) => void }

function formStatus({ rows, current, empty, value, L }: Pick<Props, 'value' | 'L'> & {
  rows: Choice[] | null | undefined; current?: Choice; empty: boolean
}) {
  if (rows === undefined) return L('Loading forms…', 'در حال دریافت فرم‌ها…')
  if (rows === null) return L('List unavailable. Check access or enter a slug.', 'فهرست در دسترس نیست. دسترسی را بررسی کنید یا نامک را وارد کنید.')
  if (empty) return L('No matching form.', 'فرمی با این مشخصات پیدا نشد.')
  if (current && !current.published) return L('Publish the form separately to show it on the site.', 'برای نمایش در سایت، فرم را جداگانه منتشر کنید.')
  if (value && !current) return L('Saved slug not found. Your selection is preserved.', 'نامک ذخیره‌شده پیدا نشد. انتخاب شما حفظ شده است.')
  if (!rows.some(row => row.published)) return L('No published forms in these results.', 'در این فهرست فرم منتشرشده‌ای نیست.')
  if (rows.length >= 40) return L('Search to see forms beyond the first 40.', 'برای یافتن فرم‌های دیگر، عنوان یا نامک را جست‌وجو کنید.')
  return null
}

export default function FormPicker({ value, L, onChange, fieldStyles, onFields }: Props) {
  const [query, setQuery] = useState('')
  const params = new URLSearchParams({ picker: '1', q: query.trim(), selected: value })
  const { rows, retry } = useBuilderOptions<Choice>('/api/admin/forms?' + params)
  const [composing, setComposing] = useState(false)
  const current = rows?.find(row => row.slug === value)
  const term = query.trim().toLowerCase()
  const matches = rows?.filter(row => (row.title + ' ' + row.slug).toLowerCase().includes(term)) ?? []
  const options = matches.filter(row => row.slug !== value)
  const refresh = () => { setQuery(''); retry() }
  const label = (form: Choice) => form.title + ' · ' + form.slug + (form.published ? '' : L(' (draft)', ' (پیش‌نویس)'))
  return <div className="bld-field bld-form-picker" data-form-picker="">
    <label>
      <span>{L('Find a form', 'جست‌وجوی فرم')}</span>
      <input className="input" type="search" dir="auto" maxLength={150} placeholder={L('Title or slug', 'عنوان یا نامک')}
        value={query} onChange={event => setQuery(event.target.value)} />
    </label>
    <select className="select" aria-label={L('Linked form', 'فرم متصل')} value={value} onChange={event => onChange(event.target.value)}>
      <option value="">{L('First published form', 'اولین فرم منتشرشده')}</option>
      {value && <option value={value}>{current ? label(current) : value}</option>}
      {options.map(form => <option value={form.slug} key={form.id}>{label(form)}</option>)}
    </select>
    <div role="status" className="muted text-sm">
      {formStatus({ rows, current, value, empty: !!term && !matches.length, L })}
    </div>
    {rows === null && <label>{L('Form slug', 'نامک فرم')}
      <input className="input" dir="ltr" key={value} defaultValue={value} maxLength={80}
        onBlur={event => { if (event.target.value !== value) onChange(event.target.value) }} />
    </label>}
    <div className="bld-form-actions">
      <button type="button" className="btn btn-ghost btn-sm" disabled={rows === undefined} onClick={refresh}>
        {rows === null ? L('Retry', 'تلاش دوباره') : L('Refresh forms', 'تازه‌سازی فرم‌ها')}
      </button>
      {current && <a className="text-link" href={'/admin/forms?form=' + current.id} target="_blank" rel="noreferrer">
        {L('Edit form', 'ویرایش فرم')}</a>}
    </div>
    {rows && <button type="button" className="btn btn-ghost btn-sm" aria-haspopup="dialog"
      onClick={() => setComposing(true)}>{L('Design a new form', 'طراحی فرم تازه')}</button>}
    {current?.fields && <FormFieldAppearance key={current.slug} slug={current.slug} fields={current.fields}
      value={fieldStyles} L={L} onChange={onFields} />}
    {composing && <ComposeForm onClose={() => setComposing(false)} onCreated={slug => {
      setComposing(false)
      onChange(slug)
      refresh()
    }} />}
  </div>
}
