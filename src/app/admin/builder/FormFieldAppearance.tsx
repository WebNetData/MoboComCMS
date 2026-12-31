'use client'

import { useState } from 'react'
import { WIDTHS, WIDTH_LABEL } from '@/modules/forms/domain/forms'
import { fieldAppearanceValue, fieldOverrides, type FieldAppearance } from '@/modules/site/domain/builder-form'
import { controls } from './formAppearanceOptions'

type Props = {
  slug: string
  fields: { id: string; label: string }[]
  value?: string
  L: (en: string, fa: string) => string
  onChange: (value: string) => void
}

const widths = { full: 'Full', twothirds: 'Two thirds', half: 'Half', third: 'Third', quarter: 'Quarter' }

export default function FormFieldAppearance({ slug, fields, value, L, onChange }: Props) {
  const [selected, select] = useState('')
  const saved = fieldOverrides(value, slug)
  const id = fields.find(field => field.id === selected)?.id ?? fields.find(field => saved[field.id])?.id ?? fields[0]?.id
  const count = Object.keys(saved).length
  if (!id && !count) return null
  const style = saved[id]
  const inherit = L('Inherit', 'از ظاهر فرم')
  const change = (key?: keyof FieldAppearance, next?: string) => {
    const current = Object.fromEntries(fields.filter(field => saved[field.id]).map(field => [field.id, saved[field.id]]))
    if (key) current[id] = { ...style, [key]: next }
    else delete current[id]
    onChange(fieldAppearanceValue(JSON.stringify({ slug, fields: current }), slug))
    select(id)
  }
  return <details className="bld-form-look" data-form-fields="">
    <summary>{L('Individual fields', 'ظاهر هر فیلد')}{count ? ` (${count})` : ''}</summary>
    <div className="bld-form-settings">
      {id && <>
        <label>
          <span>{L('Field', 'فیلد فرم')}</span>
          <select className="select" data-field-style="field" value={id} onChange={e => select(e.target.value)}>
            {fields.map(field => <option key={field.id} value={field.id}>
              {field.label} · {field.id}{saved[field.id] ? L(' (custom)', ' (سفارشی)') : ''}
            </option>)}
          </select>
        </label>
        <label>
          <span>{L('Field width', 'عرض فیلد')}</span>
          <select className="select" data-field-style="width" value={style?.width ?? ''} onChange={e => change('width', e.target.value)}>
            <option value="">{inherit}</option>
            {WIDTHS.map(width => <option key={width} value={width}>{L(widths[width], WIDTH_LABEL[width])}</option>)}
          </select>
        </label>
        <p className="muted text-sm">{L('Small screens and one-question steps always use full width.',
          'روی صفحهٔ کوچک و در حالت «هر بار یک پرسش»، فیلد تمام‌عرض است.')}</p>
        {controls.map(([key, en, fa, options]) => key === 'inputs' || key === 'labels' ? <label key={key}>
          <span>{key === 'inputs' ? L('Text boxes and choices', 'کادرهای متنی و گزینه‌ها') : L(en, fa)}</span>
          <select className="select" data-field-style={key} value={style?.[key] ?? ''} onChange={e => change(key, e.target.value)}>
            <option value="">{inherit}</option>
            {options.map(([option, english, persian]) => <option key={option} value={option}>{L(english, persian)}</option>)}
          </select>
        </label> : null)}
        <button type="button" className="btn btn-ghost btn-sm" disabled={!style} onClick={() => change()}>
          {L('Reset this field', 'بازنشانی همین فیلد')}
        </button>
      </>}
      <button type="button" className="btn btn-ghost btn-sm" disabled={!count} onClick={() => onChange('')}>
        {L('Reset all field styles', 'بازنشانی ظاهر همهٔ فیلدها')}
      </button>
    </div>
  </details>
}
