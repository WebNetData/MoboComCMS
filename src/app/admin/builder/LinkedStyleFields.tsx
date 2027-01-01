'use client'

import { useRef, useState } from 'react'
import { detachStyle, inheritStyleField, linkedOverrides, linkStyle, sharedValues, STARTER_STYLES, STYLE_LIMIT, type LinkedStyle } from '@/modules/site/domain/builder-linked-styles'
import type { AdvancedStyle, SharedField } from '@/modules/site/domain/builder-style'
import type { BuilderKit } from '@/modules/site/domain/builder-kit'
import type { ViewportLimits } from '@/modules/site/domain/grid-breakpoints'
import { styleReviewVersion } from '@/modules/site/domain/builder-style-history'
import { acceptKit, loadKit, useKit } from './kit-panel'
import LinkedStyleHistory from './LinkedStyleHistory'
import StyleFile from './StyleFile'
import StyleUsage from './StyleUsage'
import './linked-styles.css'

type Props = {
  value?: AdvancedStyle
  onChange: (style?: AdvancedStyle) => void
  L: (en: string, fa: string) => string
}

const starterNames: Record<string, string> = { preset_card: 'Soft card', preset_title: 'Responsive title', preset_panel: 'Fine frame' }
function displayName(style: LinkedStyle, L: Props['L']) {
  return starterNames[style.id] ? L(starterNames[style.id], style.name) : style.name
}

const groupLabels: Record<SharedField, [string, string]> = {
  bg: ['Background', 'پس‌زمینه'],
  color: ['Text color', 'رنگ متن'],
  borderWidth: ['Border', 'حاشیه'],
  radius: ['Corner radius', 'گردی گوشه‌ها'],
  shadow: ['Shadow', 'سایه'],
  padding: ['Padding', 'فاصلهٔ درونی'],
  paddingT: ['Tablet padding', 'فاصلهٔ درونی تبلت'],
  paddingM: ['Phone padding', 'فاصلهٔ درونی موبایل'],
  fontSize: ['Font size', 'اندازهٔ قلم'],
  fontSizeT: ['Tablet font size', 'اندازهٔ قلم تبلت'],
  fontSizeM: ['Phone font size', 'اندازهٔ قلم موبایل'],
  fontWeight: ['Font weight', 'وزن قلم'],
  letterSpacing: ['Letter spacing', 'فاصلهٔ حروف'],
  lineHeight: ['Line height', 'ارتفاع خط'],
}

function StyleOverrides({ local, source, L, onChange }: Omit<Props, 'value'> & { local: AdvancedStyle; source: LinkedStyle }) {
  const fields = linkedOverrides(local, source)
  if (!fields.length) return null
  return <ul className="bld-linked-overrides" role="list" aria-label={L('Local style overrides', 'تغییرات محلی استایل')}>
    {fields.map(field => {
      const [en, fa] = groupLabels[field]
      return <li key={field}>
        <div>
          <b>{L(en, fa)}</b>
          <p>{local.styleOff?.includes(field) ? L('Cleared locally', 'در اینجا پاک شده') : L('Set locally', 'در اینجا تنظیم شده')}</p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" data-style-inherit-field={field}
          aria-label={L(`Inherit ${en.toLowerCase()}`, `ارث‌بری ${fa}`)}
          onClick={() => onChange(inheritStyleField(local, field))}>{L('Inherit', 'ارث‌بری')}</button>
      </li>
    })}
  </ul>
}

export default function LinkedStyleFields({ value, onChange, L }: Props) {
  const kit = useKit()
  const styles = [...STARTER_STYLES, ...(kit?.styles ?? [])]
  const source = styles.find(item => item.id === value?.linkedStyle)
  const linked = value?.linkedStyle
  const overrides = sharedValues(value) || value?.styleOff?.length
  const styleSelect = useRef<HTMLSelectElement>(null)
  const restore = (next: AdvancedStyle | undefined) => {
    styleSelect.current?.focus()
    onChange(next)
  }
  const select = (id: string) => {
    const next = styles.find(style => style.id === id)
    if (next) onChange(linkStyle(value, next))
    else if (value) onChange(detachStyle(value, source))
  }
  return <details className="bld-style bld-linked" data-linked-style>
    <summary>{L('Shared style', 'استایل سراسری')}{source && <small>{displayName(source, L)}</small>}</summary>
    <div className="bld-linked-body">
      <label className="bld-field"><span>{L('Link to style', 'اتصال به استایل')}</span>
        <select className="select" ref={styleSelect} data-style-link value={linked ?? ''} disabled={!kit || kit.unavailable}
          onChange={event => select(event.target.value)}>
          <option value="">{L('Independent', 'مستقل')}</option>
          {linked && !source && <option value={linked} disabled>{L('Unavailable', 'در دسترس نیست')}</option>}
          {styles.filter(item => !item.archived || item.id === linked).map(item =>
            <option key={item.id} value={item.id}>{displayName(item, L)}{item.archived ? L(' (archived)', ' (بایگانی)') : ''}</option>)}
        </select>
      </label>
      {kit?.unavailable ? <p role="alert">{L('Could not load the kit. Reload the editor.', 'کیت بارگیری نشد. ویرایشگر را تازه کنید.')}</p> :
        <p>{L('Shares type, padding, colours, border, corners and shadow. Values you set in Advanced take priority.',
          'تایپوگرافی، فاصلهٔ درونی، رنگ‌ها، حاشیه، گردی و سایه مشترک‌اند. تنظیمات محلی در «پیشرفته» اولویت دارند.')}</p>}
      {linked && kit && !kit.unavailable && <>
        {!source && <p role="alert">{L('Style missing. Only local values apply.', 'استایل پیدا نشد. فقط تنظیمات محلی اعمال می‌شوند.')}</p>}
        <div className="bld-linked-actions">
          {source && overrides && <button type="button" className="btn btn-ghost btn-sm" data-style-inherit
            onClick={() => restore(linkStyle(value, source, true))}>{L('Clear local overrides', 'پاک کردن تغییرات محلی')}</button>}
          <button type="button" data-style-detach className="btn btn-ghost btn-sm" onClick={() => select('')}>
            {L('Detach and keep appearance', 'قطع اتصال و حفظ ظاهر')}</button>
        </div>
        {source && value && <StyleOverrides local={value} source={source} L={L} onChange={restore} />}
      </>}
      {kit?.canManage && !kit.unavailable && source?.id.startsWith('ls_') &&
        <StyleUsage key={'usage-' + source.id} id={source.id} styles={kit.styles ?? []} L={L} />}
      {kit?.canManage && <StyleManager key={linked ?? 'new'} source={source} kit={kit}
        limits={value?.kitBreakpoints ? kit.styleBreakpoints : value?.styleBreakpoints}
        values={sharedValues(detachStyle(value ?? {}, source))} L={L} />}
      {kit?.canManage && !kit.unavailable && <StyleFile kit={kit} source={source} L={L} />}
    </div>
  </details>
}

type Action = 'create' | 'update' | 'rename' | 'archive' | 'restore' | 'revert'
function StyleManager({ source, kit, limits, values, L }: {
  source?: LinkedStyle; kit: BuilderKit; limits?: ViewportLimits; values?: AdvancedStyle; L: Props['L']
}) {
  const styles = kit.styles ?? []
  const custom = source?.id.startsWith('ls_') ? source : undefined
  const [name, setName] = useState(custom?.name ?? '')
  const [parentId, setParentId] = useState(custom?.parentId ?? '')
  const [busy, setBusy] = useState(false)
  const [review, setReview] = useState(false)
  const [message, setMessage] = useState('')
  const archived = styles.filter(item => item.archived)
  const ready = !busy && !!values && !!name.trim()
  const save = async (action: Action, item?: LinkedStyle, revision?: number) => {
    if (busy || review) return
    if (action === 'update' && !window.confirm(L('Replace the shared appearance with this element’s current visual settings, including local overrides?', 'ظاهر این عنصر، از جمله تغییرات محلی آن، جایگزین استایل سراسری در همهٔ صفحه‌ها شود؟'))) return
    if (action === 'revert' && !window.confirm(L('Restore this appearance on all linked elements? The current parent, name and local overrides will stay the same.', 'ظاهر این نسخه روی همهٔ عناصر متصل اعمال شود؟ والد فعلی، نام استایل و تغییرات محلی حفظ می‌شوند.'))) return
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/builder/kit', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id: item?.id, version: item?.version, revision, name, parentId: parentId || undefined,
          ...(action === 'revert' && item ? { expectedReview: styleReviewVersion(kit, item.id) } : {}),
          ...(action === 'create' || action === 'update' ? { values } : {}) }),
      })
      if (response.status === 409) {
        setReview(true)
        await loadKit(true)
        window.dispatchEvent(new Event('mc-builder-kit'))
        setMessage(L('The style list changed. Review it before retrying.', 'فهرست تغییر کرده است. قبل از ذخیرهٔ دوباره آن را بررسی کنید.'))
        return
      }
      if (!response.ok) throw new Error()
      const result = await response.json()
      acceptKit(result.kit)
      setMessage(action === 'create'
        ? L('Saved. Choose it in the list to link this element.', 'ذخیره شد. برای اتصال این عنصر، استایل را از فهرست انتخاب کنید.')
        : L('Shared styles updated.', 'استایل‌های سراسری به‌روز شدند.'))
    } catch {
      setMessage(L('Could not save this style.', 'ذخیرهٔ استایل انجام نشد.'))
    } finally { setBusy(false) }
  }
  return <div className="bld-linked-manager">
    <label className="bld-field"><span>{L('Style name', 'نام استایل')}</span>
      <input className="input" data-style-name value={name} onChange={event => setName(event.target.value)} maxLength={60} disabled={busy} />
    </label>
    <label className="bld-field"><span>{L('Inherit from shared style', 'ارث‌بری از استایل مشترک')}</span>
      <select className="select" data-style-parent value={parentId} disabled={busy} onChange={event => setParentId(event.target.value)}>
        <option value="">{L('No parent', 'بدون والد')}</option>
        {styles.filter(item => item.id !== custom?.id && !item.archived).map(item =>
          <option value={item.id} key={item.id}>{displayName(item, L)}</option>)}
      </select>
    </label>
    {!values && <p>{L('Set a visual value in Advanced first.', 'ابتدا در «پیشرفته» یک ویژگی ظاهری تنظیم کنید.')}</p>}
    {review && <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
      setName(custom?.name ?? '')
      setParentId(custom?.parentId ?? '')
      setReview(false)
      setMessage('')
    }}>{L('Use latest version', 'استفاده از آخرین نسخه')}</button>}
    <div className="bld-linked-actions">
      <button type="button" className="btn btn-ghost btn-sm" data-style-create disabled={review || !ready || styles.length >= STYLE_LIMIT}
        onClick={() => void save('create')}>{L('Save as new style', 'ذخیره به‌عنوان استایل جدید')}</button>
      {custom && !custom.archived && <>
        <button type="button" className="btn btn-ghost btn-sm" data-style-rename
          disabled={review || busy || !name.trim() || name.trim() === custom.name} onClick={() => void save('rename', custom)}>
          {L('Rename only', 'فقط تغییر نام')}</button>
        <button type="button" className="btn btn-primary btn-sm" data-style-update disabled={review || !ready || name.trim() !== custom.name}
          onClick={() => void save('update', custom)}>{L('Apply this appearance everywhere', 'اعمال این ظاهر در همهٔ صفحه‌ها')}</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={review || busy} data-style-archive
          onClick={() => void save('archive', custom)}>{L('Archive', 'بایگانی')}</button>
      </>}
    </div>
    {custom && !custom.archived && <LinkedStyleHistory key={styleReviewVersion(kit, custom.id)} source={custom} kit={kit} limits={limits}
      disabled={busy || review} L={L} onRestore={revision => void save('revert', custom, revision)} />}
    {styles.length >= STYLE_LIMIT && <p>{L('Style limit reached. Update an existing style.', 'ظرفیت تکمیل است. یک استایل موجود را ویرایش کنید.')}</p>}
    {archived.length > 0 && <details>
      <summary>{L('Archived styles', 'استایل‌های بایگانی‌شده')}</summary>
      <p>{L('Existing links keep their appearance.', 'ظاهر عناصر متصل حفظ می‌شود.')}</p>
      {archived.map(item => <button key={item.id} type="button" disabled={review || busy} className="btn btn-ghost btn-sm"
        onClick={() => void save('restore', item)}>{L('Restore', 'بازگردانی')} {item.name}</button>)}
    </details>}
    <span role="status">{message}</span>
  </div>
}
