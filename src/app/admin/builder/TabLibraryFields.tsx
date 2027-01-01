'use client'

import { useState } from 'react'
import { detachTabTemplate, standaloneTemplate } from '@/modules/site/domain/builder-tab-library'
import type { TabFieldProps } from './TabCopyFields'
import { refreshTemplateListings } from './template-listing'

export function DetachTemplate({ item, doc, L, onChange }: TabFieldProps) {
  const [failed, setFailed] = useState(false)
  if (!doc) return null
  const detach = () => {
    const next = detachTabTemplate(item, doc)
    if (next) onChange(next, true)
    else setFailed(true)
  }
  return <details className="bld-tab-detach">
    <summary>{L('Edit an independent copy', 'ویرایش نسخهٔ مستقل')}</summary>
    <div>
      <small>{L('Keep the current design here without following future template updates.',
        'طرح فعلی به بلوک‌های همین مورد تبدیل می‌شود و دیگر تغییرات قالب را دریافت نمی‌کند.')}</small>
      <button className="btn btn-ghost btn-sm" type="button" onClick={detach}>
        {L('Convert to local blocks', 'تبدیل به بلوک‌های مستقل')}
      </button>
      {failed && <small role="status">{L('This design cannot be copied in full. It remains linked.',
        'انتقال کامل این چیدمان یا بلوک‌ها ممکن نیست. اتصال به قالب حفظ شد.')}</small>}
    </div>
  </details>
}

export function TabLibraryFields({ item, pageId, L }: Pick<TabFieldProps, 'item' | 'pageId' | 'L'>) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const empty = !item.tabBlock0p0
  const save = async () => {
    if (!name.trim() || busy || empty) return
    let doc
    try { doc = standaloneTemplate(item) } catch {
      setMessage(L('Check the blocks and columns before saving.', 'پیش از ذخیره، بلوک‌ها و ستون‌ها را بررسی کنید.'))
      return
    }
    setBusy(true)
    setMessage('')
    const response = await fetch('/api/admin/builder/templates', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pageId, name: name.trim(), kind: 'page', doc }),
    }).catch(() => null)
    const result = await response?.json().catch(() => null)
    setBusy(false)
    if (!response?.ok || !result?.saved) {
      setMessage(result?.error === 'Template limit reached'
        ? L('The template library is full.', 'ظرفیت کتابخانهٔ قالب‌ها تکمیل شده است.')
        : L('Could not save the template. Try again.', 'قالب ذخیره نشد. دوباره تلاش کنید.'))
      return
    }
    refreshTemplateListings()
    setName('')
    setMessage(L('Copy saved in your templates.', 'نسخهٔ مستقل در قالب‌های شما ذخیره شد.'))
  }
  return <details className="bld-tab-library">
    <summary>{L('Save design as a template', 'ذخیرهٔ طرح در قالب‌ها')}</summary>
    <div>
      <small>{empty ? L('Add a block first.', 'ابتدا یک بلوک اضافه کنید.')
        : L('All rows are copied to the shared library. Later edits here stay local.',
          'همهٔ ردیف‌ها در کتابخانهٔ مشترک کپی می‌شوند. ویرایش‌های بعدی این طرح روی قالب اثری ندارند.')}</small>
      <label className="bld-item-row">
        <span>{L('Template name', 'نام قالب')}</span>
        <input className="input" value={name} maxLength={80} dir="auto" disabled={busy || empty}
          onChange={event => { setName(event.target.value); setMessage('') }}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); void save() }
          }} />
      </label>
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy || empty || !name.trim()} onClick={save}>
        {busy ? L('Saving…', 'در حال ذخیره…') : L('Save a copy', 'ذخیرهٔ نسخهٔ مستقل')}
      </button>
      <small role="status">{message}</small>
    </div>
  </details>
}
