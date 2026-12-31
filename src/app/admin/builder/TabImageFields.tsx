'use client'

import { useMemo, useState } from 'react'
import { LibraryDialog } from '@/components/media/LibraryPicker'
import { CanvasImageSelection } from './CanvasImage'
import { safeSrc, WIDGET_LABELS } from '@/modules/site/domain/builder'
import {
  TAB_ALT_LIMIT, TAB_IMAGE_LIMIT, tabImageFields, tabImageSource, tabImageValues, withTabImages, type TabImage,
} from '@/modules/site/domain/builder-tab-images'
import type { TabFieldProps } from './TabCopyFields'

type ImageField = ReturnType<typeof tabImageFields>[number]
type EditorProps = {
  pageId: string
  field: ImageField
  current?: TabImage
  update: (image?: TabImage, history?: boolean) => void
  L: TabFieldProps['L']
}

function ImageEditor({ pageId, field, current, update, L }: EditorProps) {
  const [open, setOpen] = useState(false)
  const [address, setAddress] = useState('')
  const [error, setError] = useState(false)
  const src = current?.src ?? safeSrc(field.src)
  const alt = current?.alt ?? field.alt
  const replace = (url: string) => {
    const next = tabImageSource(url.trim(), safeSrc)
    setError(!next)
    if (!next) return
    setAddress('')
    update({ src: next, alt: next === src ? alt : '' })
  }
  return <>
    {src && <img className="bld-tab-thumb" loading="lazy" src={src} alt={alt} />}
    <button type="button" className="btn btn-ghost btn-sm" data-tab-image-picker="" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {L('Choose from library', 'انتخاب از کتابخانه')}
    </button>
    {open && <LibraryDialog kind="image" onClose={() => setOpen(false)} renderSelection={asset => {
      const initial = asset.url === src ? alt : asset.alt.slice(0, TAB_ALT_LIMIT)
      return <CanvasImageSelection key={asset.id + ':' + asset.revision} pageId={pageId} asset={asset} L={L}
        image={{ src, alt: initial, altLimit: TAB_ALT_LIMIT }}
        commit={(url, edited) => {
          if (!tabImageSource(url, safeSrc)) return L('Choose a shorter image address.', 'نشانی تصویر باید حداکثر ۶۰۰ نویسه باشد.')
          setAddress('')
          setError(false)
          setOpen(false)
          update({ src: url, alt: edited ?? initial })
          return undefined
        }} />
    }} />}
    <label className="bld-item-row">
      <span>{L('Or paste an image address', 'یا نشانی تصویر را وارد کنید')}</span>
      <input className="input" dir="ltr" value={address} placeholder={src || 'https://…'}
        aria-invalid={error} onChange={event => { setAddress(event.target.value); setError(false) }}
        onKeyDown={event => {
          if (event.key === 'Enter') { event.preventDefault(); replace(address) }
        }} />
    </label>
    {address && <button type="button" className="btn btn-ghost btn-sm" onClick={() => replace(address)}>
      {L('Apply address', 'اعمال نشانی')}
    </button>}
    {error && <small role="alert">{L('Use a local path or HTTPS address up to 600 characters.',
      'مسیر داخلی یا نشانی HTTPS تا ۶۰۰ نویسه وارد کنید.')}</small>}
    {src && <>
      <label className="bld-item-row">
        <span>{L('Alternative text', 'متن جایگزین تصویر')}</span>
        <input className="input" dir="auto" value={alt} maxLength={TAB_ALT_LIMIT}
          onChange={event => update({ ...current, alt: event.target.value }, false)} />
      </label>
      <small>{L('Leave blank only for decorative images.', 'فقط برای تصویر تزئینی خالی بگذارید.')}</small>
    </>}
    {current && <button className="btn btn-ghost btn-sm" type="button" data-tab-image-reset="" onClick={() => update()}>
      {L('Restore template image and text', 'بازگشت به تصویر و متن جایگزین قالب')}
    </button>}
  </>
}

export function TabImageFields({ item, pageId, doc, onChange, L }: TabFieldProps) {
  const [selected, select] = useState('')
  const fields = useMemo(() => doc ? tabImageFields(doc) : [], [doc])
  const values = tabImageValues(item, safeSrc)
  if (!doc || (!fields.length && !values.size)) return null
  const field = fields.find(f => f.target === selected) ?? fields.find(f => values.has(f.target)) ?? fields[0]
  const missing = [...values.keys()].filter(target => !fields.some(f => f.target === target))
  const update = (image?: TabImage, history = true) => {
    select(field.target)
    const next = new Map(values)
    if (image) next.set(field.target, image)
    else next.delete(field.target)
    onChange(withTabImages(item, next), history)
  }
  return <details className="bld-tab-images">
    <summary>{L('Customize template images', 'ویرایش تصاویر قالب')} <bdi dir="ltr">{values.size} / {TAB_IMAGE_LIMIT}</bdi></summary>
    <div>
      <small>{L('Only this item changes. Linked images follow their data source.',
        'فقط همین مورد تغییر می‌کند. تصویرهای پویا از منبع داده پیروی می‌کنند.')}</small>
      {field && <label className="bld-item-row">
        <span>{L('Image in template', 'تصویر داخل قالب')}</span>
        <select className="select" value={field.target} onChange={event => select(event.target.value)}>
          {fields.map((f, i) => {
            const label = WIDGET_LABELS[f.type]
            return <option key={f.target} value={f.target}>
              {values.has(f.target) ? '✓ ' : ''}{i + 1}. {f.name || f.alt || L(label.en, label.fa)}
            </option>
          })}
        </select>
      </label>}
      {field && (values.has(field.target) || values.size < TAB_IMAGE_LIMIT
        ? <ImageEditor key={field.target + ':' + (values.get(field.target)?.src ?? '')} field={field} pageId={pageId}
            current={values.get(field.target)} update={update} L={L} />
        : <small>{L('Restore an image before changing another.', 'ابتدا یک تصویر را به حالت اصلی برگردانید.')}</small>)}
      {!!missing.length && <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
        const next = new Map(values)
        for (const target of missing) next.delete(target)
        onChange(withTabImages(item, next), true)
      }}>{L('Clear unavailable images', 'پاک کردن تصاویر ناموجود')} ({missing.length})</button>}
    </div>
  </details>
}
