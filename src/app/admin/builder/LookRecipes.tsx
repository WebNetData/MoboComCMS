'use client'

import { useState } from 'react'
import type { AdvancedStyle } from '@/modules/site/domain/builder-style'
import { applyBuilderLook, BUILDER_LOOKS, currentLook, type LookGroup } from './builder-looks'
import './look-recipes.css'

type Props = {
  value: AdvancedStyle | undefined
  onChange: (value: AdvancedStyle | undefined) => void
  L: (en: string, fa: string) => string
}

export default function LookRecipes({ value, onChange, L }: Props) {
  const [notice, setNotice] = useState('')
  return <details className="bld-style bld-looks">
    <summary>{L('Quick styles', 'استایل‌های آماده')}</summary>
    <div className="bld-look-body">
      <p>{L('Fine-tune a style in Advanced after applying it.', 'بعد از اعمال استایل، جزئیات آن را در بخش پیشرفته تنظیم کنید.')}</p>
      <LookChoices group="surface" label={L('Surface', 'پس‌زمینه')} value={value} onChange={onChange} onNotice={setNotice} L={L} />
      <LookChoices group="motion" label={L('Motion', 'حرکت')} value={value} onChange={onChange} onNotice={setNotice} L={L} />
      <span className="sr-only" role="status">{notice}</span>
    </div>
  </details>
}

function LookChoices({ group, label, value, onChange, onNotice, L }: Props & {
  group: LookGroup
  label: string
  onNotice: (notice: string) => void
}) {
  const current = currentLook(value, group)
  const options = BUILDER_LOOKS[group]
  const reset = () => {
    onChange(applyBuilderLook(value, group, null))
    onNotice(L(`${label} cleared.`, group === 'surface' ? 'جلوهٔ پس‌زمینه پاک شد.' : 'جلوهٔ حرکت پاک شد.'))
  }
  return <fieldset className="bld-look-set">
    <legend>{label}</legend>
    {current === 'custom' && <p className="bld-look-custom">{L('Custom settings active. Applying a preset replaces these settings.', 'تنظیمات سفارشی فعال است. انتخاب یک گزینه جایگزین این تنظیمات می‌شود.')}</p>}
    <div className="bld-look-grid">
      {options.map(look => {
        const name = L(look.name.en, look.name.fa)
        return <button type="button" className="bld-look-choice" data-look={look.id} key={look.id} aria-pressed={current === look.id} onClick={() => {
          if (current === look.id) return
          onChange(applyBuilderLook(value, group, look.id))
          onNotice(L(`${name} applied.`, `«${name}» اعمال شد.`))
        }}>
          <span className="bld-look-sample" aria-hidden="true"><i /></span>
          <strong>{name}</strong>
          <small>{L(look.hint.en, look.hint.fa)}</small>
        </button>
      })}
    </div>
    <button type="button" className="btn btn-ghost btn-sm bld-look-clear" aria-disabled={current === null} onClick={current === null ? undefined : reset}>
      {group === 'surface' ? L('Clear surface effect', 'پاک‌کردن جلوهٔ پس‌زمینه') : L('Clear motion effects', 'پاک‌کردن جلوه‌های حرکت')}
    </button>
  </fieldset>
}
