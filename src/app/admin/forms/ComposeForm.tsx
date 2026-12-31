'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import PublicForm from '@/components/site/PublicForm'
import { normalizeForm, publicForm, type FormDefinition } from '@/modules/forms/domain/forms'
import Builder from './Builder'
import { blankForm } from './shared'
import './compose-form.css'

type Props = { onClose: () => void; onCreated: (slug: string) => void }

export default function ComposeForm({ onClose, onCreated }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const [form, setForm] = useState(blankForm)
  const [preview, setPreview] = useState<FormDefinition | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const dirty = useRef(false)

  useEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    function warn(event: BeforeUnloadEvent) {
      if (dirty.current) { event.preventDefault(); event.returnValue = '' }
    }
    window.addEventListener('beforeunload', warn)
    return () => { window.removeEventListener('beforeunload', warn); modal.close() }
  }, [])

  function edit(next: FormDefinition) {
    dirty.current = true
    setForm(next)
    setError('')
  }
  function cancel() {
    if (saving || (dirty.current && !window.confirm('تغییرات ذخیره‌نشدهٔ این فرم کنار گذاشته شود؟'))) return
    onClose()
  }
  function jump(selector: string) {
    const region = dialog.current?.querySelector<HTMLElement>(selector)
    if (!region) return
    region.querySelector<HTMLElement>('button:enabled, input:enabled')?.focus({ preventScroll: true })
    region.scrollIntoView({ block: 'start' })
  }
  function validate() {
    setError('')
    try { return normalizeForm(form) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'مشخصات فرم را بررسی کنید.') }
  }
  async function save() {
    const draft = validate()
    if (!draft || saving) return
    setSaving(true)
    try {
      const { title, slug, fields, description, successText, settings } = draft
      const response = await fetch('/api/admin/forms?picker=1', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, slug, fields, description, successText, settings: { steps: settings?.steps }, published: false }),
      })
      const saved = await response.json()
      if (!response.ok || saved?.published !== false || saved.slug !== slug || !Number.isSafeInteger(saved.id)) {
        setError(saved?.error || 'ذخیره تأیید نشد. فهرست فرم‌ها را بررسی کنید.')
        return
      }
      dirty.current = false
      onCreated(slug)
    } catch {
      setError('ارتباط قطع شد. پیش از تلاش دوباره، فهرست فرم‌ها را بررسی کنید.')
    } finally {
      setSaving(false)
    }
  }
  if (typeof document === 'undefined') return null
  return createPortal(<dialog className="sa fb-compose" ref={dialog} dir="rtl" lang="fa" aria-labelledby={heading}
    data-canvas-dialog="" data-inspector-dialog="" onCancel={event => { event.preventDefault(); cancel() }}>
    <header>
      <div>
        <h2 id={heading}>طراحی فرم تازه</h2>
        <p>پیش‌نویس فرم جدا از طرح ذخیره می‌شود. برای انتشار، از «ویرایش فرم» استفاده کنید.</p>
      </div>
      <div className="fb-compose-actions">
        <button type="button" className="btn btn-ghost btn-sm" disabled={saving} onClick={cancel}>انصراف</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={saving} onClick={() => {
          if (preview) { setPreview(null); return }
          const valid = validate()
          if (valid) setPreview(publicForm(valid))
        }}>{preview ? 'بازگشت به طراحی' : 'پیش‌نمایش فرم'}</button>
        <button type="button" className="btn btn-primary btn-sm" disabled={saving}
          onClick={() => void save()}>{saving ? 'در حال ذخیره…' : 'ذخیره و اتصال پیش‌نویس'}</button>
      </div>
      {!preview && <div className="fb-compose-jump">
        <button type="button" className="text-link" onClick={() => jump('.fb-palette')}>افزودن فیلد</button>
        <button type="button" className="text-link" onClick={() => jump('.fb-canvas')}>چیدمان و مراحل</button>
        <button type="button" className="text-link" onClick={() => jump('.fb-inspector')}>ویژگی‌ها</button>
      </div>}
      {error && <p role="alert">{error}</p>}
    </header>
    <div className="fb-compose-body" inert={saving}>
      {preview ? <><p>در پیش‌نمایش پاسخی ثبت نمی‌شود.</p><PublicForm form={preview} preview /></> : <>
        <div className="fb-compose-name">
          <label className="sa-field"><span>عنوان فرم</span>
            <input className="input" maxLength={150} value={form.title} onChange={e => edit({ ...form, title: e.target.value })} />
          </label>
          <label className="sa-field"><span>نامک فرم</span>
            <input className="input" dir="ltr" maxLength={80} placeholder="contact-us" value={form.slug}
              onChange={e => edit({ ...form, slug: e.target.value.toLowerCase() })} />
          </label>
        </div>
        <Builder form={form} onChange={edit} />
      </>}
    </div>
  </dialog>, document.body)
}
