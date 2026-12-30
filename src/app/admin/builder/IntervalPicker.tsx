'use client'

import { useId, useState } from 'react'
import { useKit } from './kit-panel'

type Props = {
  L: (en: string, fa: string) => string
  format: (width: number) => string
  onApplied: () => void
}

export default function IntervalPicker({ L, format, onApplied }: Props) {
  const kit = useKit()
  const [name, setName] = useState('')
  const helpId = useId()
  const intervals = kit?.intervals
  if (!intervals?.length) return null
  const selected = intervals.find(interval => interval.name === name)

  function apply(form: HTMLFormElement | null) {
    const min = form?.elements.namedItem('min')
    const max = form?.elements.namedItem('max')
    if (!selected || !(min instanceof HTMLInputElement) || !(max instanceof HTMLInputElement)) return
    min.value = String(selected.min)
    max.value = String(selected.max)
    onApplied()
    min.focus()
  }

  return <div data-kit-interval-picker="">
    <div className="bld-style-range-fields">
      <label className="bld-field">
        <span>{L('Saved width interval', 'بازهٔ عرض ذخیره‌شده')}</span>
        <select className="select" data-kit-interval-select="" aria-describedby={helpId}
          value={selected?.name ?? ''} onChange={event => {
            event.stopPropagation()
            setName(event.currentTarget.value)
          }}>
          <option value="">{L('Choose an interval', 'انتخاب بازه')}</option>
          {intervals.map(({ name, min, max }) =>
            <option key={name} value={name}>{name} · {format(min)}–{format(max)}</option>)}
        </select>
      </label>
    </div>
    <p id={helpId} className="muted">{L(
      'Copies the widths into this range. Later changes to the saved interval leave these widths as entered.',
      'عرض‌ها در این بازه کپی می‌شوند. تغییر بعدی بازهٔ ذخیره‌شده، عرض‌های واردشده را تغییر نمی‌دهد.',
    )}</p>
    <button type="button" className="btn btn-ghost btn-sm" data-kit-interval-apply=""
      disabled={!selected} onClick={event => apply(event.currentTarget.closest("form"))}>
      {L('Use widths', 'استفاده از عرض‌ها')}
    </button>
  </div>
}
