'use client'
import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { componentValues, type ComponentDef } from '@/modules/site/domain/components'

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

/** Picks a site component for the block and edits its field values; the component's code is never edited here. */
export default function ComponentFields({ componentId, values, L, onChange }: { componentId: string; values: string; L: L; onChange: (props: { componentId: string; values: string }) => void }) {
  const [picker, setPicker] = useState<Picker | null>()
  const locale = L('en', 'fa')
  useEffect(() => { let live = true; void loadLibrary(locale).then(c => { if (live) setPicker(c) }); return () => { live = false } }, [locale])
  const list = picker?.components ?? []
  const def = list.find(c => c.id === componentId)
  const current = def ? componentValues(def, values) : {}
  const set = (key: string, value: string) => onChange({ componentId, values: JSON.stringify({ ...current, [key]: value }) })

  if (picker === undefined) return <p className="muted text-sm" role="status">{L('Loading components…', 'در حال دریافت کامپوننت‌ها…')}</p>
  if (!picker) return <p className="muted text-sm" role="status">{L('Components are unavailable.', 'کامپوننت‌ها در دسترس نیستند.')}</p>
  return <div className="bld-component">
    <label className="bld-field"><span>{L('Component', 'کامپوننت')}</span>
      <select className="select" value={def ? componentId : ''} onChange={e => { const next = list.find(c => c.id === e.target.value); onChange({ componentId: e.target.value, values: next ? JSON.stringify(componentValues(next, '{}')) : '{}' }) }}>
        <option value="">{L('Choose…', 'انتخاب کنید…')}</option>
        {[...new Set(list.map(c => c.category || ''))].map(cat => <optgroup key={cat} label={cat || L('Other', 'سایر')}>{list.filter(c => (c.category || '') === cat).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}
      </select>
    </label>
    {picker.conflicts.includes(componentId) ? <p className="muted text-sm" role="status">{L('This component ID has conflicting definitions. Choose a different component.', 'برای این شناسه چند تعریف متداخل وجود دارد. کامپوننت دیگری انتخاب کنید.')}</p>
      : !list.length && <p className="muted text-sm">{L('No components yet.', 'هنوز کامپوننتی ساخته نشده است.')} <Link href="/admin/components" target="_blank">{L('Create one', 'ساخت کامپوننت')}</Link></p>}
    {def?.description && <p className="muted text-sm">{def.description}</p>}
    {def?.fields.map(f => {
      const value = current[f.key] ?? ''
      if (f.type === 'toggle') return <label className="bld-check" key={f.key}><input type="checkbox" checked={value === '1'} onChange={e => set(f.key, e.target.checked ? '1' : '')} />{f.label}</label>
      if (f.type === 'select') return <label className="bld-field" key={f.key}><span>{f.label}</span><select className="select" value={value} onChange={e => set(f.key, e.target.value)}>{f.options.map(o => <option key={o} value={o}>{o}</option>)}</select></label>
      if (f.type === 'textarea') return <label className="bld-field" key={f.key}><span>{f.label}</span><textarea className="textarea" rows={3} value={value} onChange={e => set(f.key, e.target.value)} /></label>
      if (f.type === 'color') return <label className="bld-field" key={f.key}><span>{f.label}</span><span className="bld-color-row"><input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'} onChange={e => set(f.key, e.target.value)} /><input className="input mono" dir="ltr" value={value} onChange={e => set(f.key, e.target.value)} placeholder="#2563eb / var(--primary)" /></span></label>
      return <label className="bld-field" key={f.key}><span>{f.label}</span><input className="input" type={f.type === 'number' ? 'number' : 'text'} dir={f.type === 'url' || f.type === 'image' || f.type === 'number' ? 'ltr' : undefined} value={value} placeholder={f.type === 'image' ? '/uploads/… یا https://…' : f.type === 'url' ? '/page یا https://…' : undefined} onChange={e => set(f.key, e.target.value)} /></label>
    })}
    {def && <Link className="text-sm" href={`/admin/components#${def.id}`} target="_blank">{L('Edit this component’s design', 'ویرایش طراحی همین کامپوننت ↗')}</Link>}
  </div>
}
