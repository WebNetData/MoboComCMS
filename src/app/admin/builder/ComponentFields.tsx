'use client'
import { useEffect, useId, useState } from 'react'
import Link from '@/components/AppLink'
import { componentOverrides, type ComponentDef, type ComponentField } from '@/modules/site/domain/components'
import './component-fields.css'

type L = (en: string, fa: string) => string
type Picker = { components: ComponentDef[]; conflicts: string[] }
const pending = new Map<string, Promise<Picker | null>>()
function loadLibrary(locale: string) {
  const existing = pending.get(locale)
  if (existing) return existing
  const request = fetch(`/api/admin/components?view=picker&locale=${locale}`, { cache: 'no-store' })
    .then(response => response.ok ? response.json() as Promise<Picker> : null)
    .catch(() => null)
    .finally(() => pending.delete(locale))
  pending.set(locale, request)
  return request
}

function ComponentValueEditor({ field, id, statusId, value, L, onChange }: {
  field: ComponentField
  id: string
  statusId: string
  value: string
  L: L
  onChange: (value: string, history?: boolean) => void
}) {
  // Keep partially typed URLs, colors and numbers visible while they are being edited.
  const [draft, setDraft] = useState<string | null>(null)
  const labelId = `${id}-label`
  const textInput = { id, 'aria-labelledby': labelId, 'aria-describedby': statusId, value: draft ?? value, onBlur: () => setDraft(null) }
  const setText = (next: string) => {
    setDraft(next)
    onChange(next)
  }
  if (field.type === 'toggle') return <input id={id} type="checkbox" aria-labelledby={labelId} aria-describedby={statusId}
    checked={value === '1'} onChange={event => onChange(event.target.checked ? '1' : '', true)} />
  if (field.type === 'select') return <select id={id} className="select" aria-labelledby={labelId} aria-describedby={statusId} value={value}
    onChange={event => onChange(event.target.value, true)}>{field.options.map(option => <option key={option} value={option}>{option}</option>)}</select>
  if (field.type === 'textarea') return <textarea {...textInput} className="textarea" rows={3} maxLength={8000}
    onChange={event => setText(event.target.value)} />
  if (field.type === 'color') return <div className="bld-comp-color">
    <input type="color" aria-label={L(`Pick color for ${field.label}`, `انتخاب رنگ برای ${field.label}`)} aria-describedby={statusId}
      value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'} onChange={event => onChange(event.target.value, true)} />
    <input {...textInput} className="input mono" dir="ltr" placeholder="#2563eb / var(--primary)"
      onChange={event => setText(event.target.value)} />
  </div>
  const isAddress = field.type === 'url' || field.type === 'image'
  const isNumber = field.type === 'number'
  return <input {...textInput} className="input" type={isNumber ? 'number' : 'text'} step={isNumber ? 'any' : undefined}
    dir={isAddress || isNumber ? 'ltr' : undefined} maxLength={field.type === 'text' ? 2000 : undefined}
    placeholder={isAddress ? '/… / https://…' : undefined} onChange={event => setText(event.target.value)} />
}

/** Selects a library component and stores only this block's field overrides. */
export default function ComponentFields({ componentId, values, L, onChange }: {
  componentId: string
  values: string
  L: L
  onChange: (props: { componentId: string; values: string }, history?: boolean) => void
}) {
  const [picker, setPicker] = useState<Picker | null>()
  const pickerId = useId()
  const locale = L('en', 'fa')
  useEffect(() => { let live = true; void loadLibrary(locale).then(c => { if (live) setPicker(c) }); return () => { live = false } }, [locale])
  const list = picker?.components ?? []
  const def = list.find(c => c.id === componentId)
  const overrides = def ? componentOverrides(def, values) : {}
  const writeOverrides = (next: Record<string, string>, history = false) => onChange({ componentId, values: JSON.stringify(next) }, history)
  const reset = (field: string, controlId: string) => {
    const remaining = { ...overrides }
    delete remaining[field]
    document.getElementById(controlId)?.focus()
    writeOverrides(remaining, true)
  }

  if (picker === undefined) return <p className="muted text-sm" role="status">{L('Loading components…', 'در حال دریافت کامپوننت‌ها…')}</p>
  if (!picker) return <p className="muted text-sm" role="status">{L('Components are unavailable.', 'کامپوننت‌ها در دسترس نیستند.')}</p>
  return <div className="bld-component">
    <label className="bld-field"><span>{L('Component', 'کامپوننت')}</span>
      <select id={pickerId} className="select" value={def ? componentId : ''}
        onChange={event => onChange({ componentId: event.target.value, values: '{}' }, true)}>
        <option value="">{L('Choose…', 'انتخاب کنید…')}</option>
        {[...new Set(list.map(c => c.category || ''))].map(cat => <optgroup key={cat} label={cat || L('Other', 'سایر')}>{list.filter(c => (c.category || '') === cat).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}
      </select>
    </label>
    {picker.conflicts.includes(componentId) ? <p className="muted text-sm" role="status">{L('This component ID has conflicting definitions. Choose a different component.', 'برای این شناسه چند تعریف متداخل وجود دارد. کامپوننت دیگری انتخاب کنید.')}</p>
      : !list.length && <p className="muted text-sm">{L('No components yet.', 'هنوز کامپوننتی ساخته نشده است.')} <Link href="/admin/components" target="_blank">{L('Create one', 'ساخت کامپوننت')}</Link></p>}
    {def?.description && <p className="muted text-sm">{def.description}</p>}
    {Object.keys(overrides).length > 0 && <button className="btn btn-ghost btn-sm bld-comp-reset-all" type="button" data-component-reset-all
      onClick={() => { document.getElementById(pickerId)?.focus(); writeOverrides({}, true) }}>
      {L('Use all library defaults', 'استفاده از همهٔ پیش‌فرض‌ها')}
    </button>}
    {def?.fields.map(field => {
      const { key, label, type } = field
      const controlId = `${pickerId}-${key}`
      const statusId = `${controlId}-status`
      const custom = Object.hasOwn(overrides, key)
      return <div className="bld-comp-field" key={`${componentId}:${key}:${type}`} data-component-field={key}
        data-component-field-state={custom ? 'custom' : 'inherited'}>
        <div className="bld-comp-field-head">
          <label id={`${controlId}-label`} htmlFor={controlId}>{label}</label>
          <small id={statusId}>{custom ? L('Custom', 'سفارشی') : L('Library default', 'پیش‌فرض کتابخانه')}</small>
        </div>
        <ComponentValueEditor field={field} id={controlId} statusId={statusId} value={custom ? overrides[key] : field.default} L={L}
          onChange={(value, history) => writeOverrides({ ...overrides, [key]: value }, history)} />
        {custom && <button type="button" className="btn btn-ghost btn-sm bld-comp-reset" data-component-reset={key}
          aria-label={L(`Use library default for ${label}`, `استفاده از پیش‌فرض «${label}»`)} onClick={() => reset(key, controlId)}>
          {L('Use default', 'استفاده از پیش‌فرض')}
        </button>}
      </div>
    })}
    {def && <Link className="text-sm" href={`/admin/components#${def.id}`} target="_blank">{L('Edit this component’s design', 'ویرایش طراحی همین کامپوننت ↗')}</Link>}
  </div>
}
