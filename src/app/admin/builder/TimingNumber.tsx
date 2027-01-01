'use client'

import { useState } from 'react'

type NumericProps = {
  field: string
  label: string
  unit?: string
  min: number
  max: number
  value: number | undefined
  inherit?: number
  onClear?: () => void
  onChange: (value: number) => void
}

/** Keep partial input local while typing. The document only sees valid, whole numbers. */
export default function TimingNumber({ field, label, unit, min, max, value, inherit, onChange, onClear }: NumericProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = (raw: string) => {
    setDraft(null)
    if (!raw) {
      if (value !== undefined) onClear?.()
      return
    }
    if (!Number.isFinite(Number(raw))) return
    const next = Math.min(max, Math.max(min, Math.round(Number(raw))))
    if (next !== value) onChange(next)
  }
  return <label className="bld-motion-number">
    <span>{label}{unit && <> <bdi dir="ltr">({unit})</bdi></>}</span>
    <input className="input num" type="number" dir="ltr" inputMode="numeric" data-motion-field={field}
      value={draft ?? value ?? ''} placeholder={inherit === undefined ? undefined : String(inherit)} min={min} max={max} step={1}
      onChange={event => {
        const raw = event.currentTarget.value
        setDraft(raw)
        const next = event.currentTarget.valueAsNumber
        if (Number.isInteger(next) && next >= min && next <= max && next !== value) onChange(next)
      }}
      onBlur={event => commit(event.currentTarget.value)}
      onKeyDown={event => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          event.preventDefault()
          event.currentTarget.blur()
        }
      }} />
  </label>
}
