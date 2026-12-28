'use client'

import { useId, useState } from 'react'
import { STICKY, type AdvancedStyle } from '@/modules/site/domain/builder-style'

type L = (en: string, fa: string) => string
const fields = {
  desktop: { position: 'sticky', offset: 'stickyOffset' },
  tablet: { position: 'stickyT', offset: 'stickyOffsetT' },
  phone: { position: 'stickyM', offset: 'stickyOffsetM' },
} as const

type Device = keyof typeof fields
type OffsetKey = (typeof fields)[Device]['offset']

function StickyOffset({ field, value, inherited, L, onChange }: {
  field: OffsetKey
  value?: number
  inherited: number
  L: L
  onChange: (value: number | undefined) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const hintId = useId()
  const responsive = field !== 'stickyOffset'
  return <label className="bld-field">
    <span id={`${hintId}-label`}>{L('Distance from the edge (px)', 'فاصله از لبه (پیکسل)')}</span>
    <input className="input num" type="number" dir="ltr" inputMode="numeric" min={0} max={300} step={1}
      data-sticky-field={field} aria-labelledby={`${hintId}-label`} aria-describedby={responsive ? hintId : undefined}
      value={draft ?? value ?? ''} placeholder={String(inherited)}
      onChange={event => setDraft(event.currentTarget.value)}
      onBlur={event => {
        setDraft(null)
        const { value: raw, valueAsNumber, validity } = event.currentTarget
        if (validity.badInput) return
        if (raw && !Number.isFinite(valueAsNumber)) return
        const next = raw ? Math.min(300, Math.max(0, Math.round(valueAsNumber))) : undefined
        if (next !== value) onChange(next)
      }}
      onKeyDown={event => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          event.preventDefault()
          event.currentTarget.blur()
        }
      }} />
    {responsive && <small id={hintId} className="muted text-sm">{L(
      `Leave empty to use the desktop distance (${inherited}px).`,
      `برای استفاده از فاصلهٔ دسکتاپ (${inherited.toLocaleString('fa-IR')} پیکسل)، مقدار را خالی بگذارید.`,
    )}</small>}
  </label>
}

export default function StickyFields({ style, device, L, patch }: {
  style: AdvancedStyle
  device: Device
  L: L
  patch: (change: Partial<AdvancedStyle>, history: boolean) => void
}) {
  const { position, offset } = fields[device]
  const desktop = device === 'desktop'
  const mode = style[position] ?? ''
  const effective = mode || style.sticky
  const labels = { top: L('Top edge', 'لبهٔ بالا'), bottom: L('Bottom edge', 'لبهٔ پایین'), off: L('Off', 'خاموش') }
  const desktopLabel = labels[style.sticky ?? 'off']
  return <>
    <label className="bld-field">
      <span>{L('Sticky position', 'چسبندگی به لبه هنگام پیمایش')}</span>
      <select className="select" data-sticky-field={position} value={mode} onChange={event => {
        const next = event.currentTarget.value
        const clearOffset = desktop ? !next : next === 'off'
        patch({ [position]: next || undefined, ...(clearOffset ? { [offset]: undefined } : {}) }, true)
      }}>
        <option value="">{desktop ? labels.off : L(`Use desktop (${desktopLabel})`, `همان دسکتاپ (${desktopLabel})`)}</option>
        {!desktop && <option value="off">{labels.off}</option>}
        {STICKY.map(edge => <option key={edge} value={edge}>{labels[edge]}</option>)}
      </select>
    </label>
    {(effective === 'top' || effective === 'bottom') && <StickyOffset key={offset} field={offset} value={style[offset]}
      inherited={desktop ? 0 : (style.stickyOffset ?? 0)} L={L} onChange={next => patch({ [offset]: next }, true)} />}
  </>
}
