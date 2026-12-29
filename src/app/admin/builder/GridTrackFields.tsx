'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { DEFAULT_TRACKS, readLayout, type ColumnLayout, type Tracks } from '@/modules/site/domain/builder-layout'
import { equalWidths, MIN_WIDTH, moveDivider, setTrackWidth, TOTAL_WIDTH } from '@/modules/site/domain/builder-tracks'
import { useGridDevice, type TrackPreview } from './grid-preview'
import './grid-tracks.css'

type Translate = (en: string, fa: string) => string
type Device = keyof Tracks
type Resize = { from: number; pointer: number; index: number; scale: number; frame: number }
const same = (a: number[], b: number[]) => a.every((n, i) => n === b[i])
const percent = (n: number) => n / 10 + '%'

function WidthField({ value, label, max, commit }: {
  value: number; label: string; max: number; commit: (n: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return <label>
    <span>{label}</span>
    <input className="input num" type="number" dir="ltr" min={MIN_WIDTH / 10} max={max / 10} step={0.1}
      value={draft ?? value / 10} onChange={event => setDraft(event.currentTarget.value)}
      onBlur={event => {
        const n = event.currentTarget.valueAsNumber
        setDraft(null)
        if (Number.isFinite(n)) commit(n * 10)
      }}
      onKeyDown={event => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          event.preventDefault()
          event.currentTarget.blur()
        }
        if (event.key === 'Escape') { event.stopPropagation(); setDraft(null) }
      }} />
  </label>
}

function WidthEditor({ preview, groupId, device, widths, onChange, L }: {
  preview: TrackPreview | null; groupId?: string; device: Device; widths: number[]; onChange: (values: number[]) => void; L: Translate
}) {
  const [draft, setDraft] = useState<number[] | null>(null)
  const drag = useRef<Resize | null>(null)
  const shown = draft ?? widths
  const defaults = equalWidths(widths.length)
  const resize = preview?.resize
  useEffect(() => () => {
    if (drag.current) {
      cancelAnimationFrame(drag.current.frame)
      resize?.(groupId, null, undefined, device)
      drag.current = null
    }
  }, [resize, groupId, device])

  function finish(next?: number[]) {
    if (drag.current) cancelAnimationFrame(drag.current.frame)
    drag.current = null
    setDraft(null)
    if (!next || same(widths, next)) { resize?.(groupId, null, undefined, device); return }
    resize?.(groupId, next, true, device)
    onChange(next)
  }

  function begin(event: PointerEvent<HTMLDivElement>, index: number) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return
    const handle = event.currentTarget
    const bar = handle.parentElement
    if (!bar) return
    handle.focus({ preventScroll: true })
    handle.setPointerCapture(event.pointerId)
    const direction = getComputedStyle(bar).direction === 'rtl' ? -1 : 1
    drag.current = { from: event.clientX, pointer: event.pointerId, index, frame: 0,
      scale: direction * TOTAL_WIDTH / Math.max(1, bar.getBoundingClientRect().width) }
  }
  function move(event: PointerEvent<HTMLDivElement>, end: boolean) {
    const current = drag.current
    if (!current || event.pointerId !== current.pointer) return
    const next = moveDivider(widths, current.index, (event.clientX - current.from) * current.scale)
    if (end) return finish(next)
    cancelAnimationFrame(current.frame)
    current.frame = requestAnimationFrame(() => {
      if (drag.current !== current) return
      setDraft(next)
      resize?.(groupId, next, undefined, device)
    })
  }
  function key(event: KeyboardEvent<HTMLDivElement>, i: number) {
    if (event.key === 'Escape' && drag.current) {
      event.preventDefault()
      event.stopPropagation()
      finish()
      return
    }
    if (drag.current || event.ctrlKey || event.metaKey || event.altKey) return
    const direction = getComputedStyle(event.currentTarget).direction === 'rtl' ? -1 : 1
    const increment = event.shiftKey ? 50 : 10
    const steps: Record<string, number> = { ArrowLeft: -direction * increment, ArrowRight: direction * increment,
      ArrowUp: increment, ArrowDown: -increment, Home: -TOTAL_WIDTH, End: TOTAL_WIDTH }
    const step = steps[event.key]
    if (!step) return
    event.preventDefault()
    event.stopPropagation()
    finish(moveDivider(widths, i, step))
  }

  return <>
    <div className="bld-track-scroll">
      <div className="bld-track-bar" style={{ minInlineSize: Math.ceil(30 * TOTAL_WIDTH / Math.min(...widths)) }}>
        {shown.map((n, index) => <span key={'track-' + index} aria-hidden="true" style={{ flex: n }}>{index + 1}</span>)}
        {shown.slice(0, -1).map((n, i) => {
          const at = shown.slice(0, i + 1).reduce((a, b) => a + b, 0)
          return <div key={'handle-' + i} role="slider" tabIndex={0} className="bld-track-handle"
            style={{ insetInlineStart: `calc(${percent(at)} - 14px)` }}
            aria-label={L(`Width of column ${i + 1} beside ${i + 2}`, `عرض ستون ${i + 1} کنار ستون ${i + 2}`)}
            aria-valuemin={MIN_WIDTH / 10} aria-valuemax={(n + shown[i + 1] - MIN_WIDTH) / 10}
            aria-valuenow={n / 10} aria-valuetext={percent(n)}
            onKeyDown={event => key(event, i)} onPointerDown={event => begin(event, i)}
            onPointerMove={event => move(event, false)} onPointerUp={event => move(event, true)}
            onPointerCancel={() => finish()} onLostPointerCapture={() => { if (drag.current) finish() }} />
        })}
      </div>
    </div>
    <div className="bld-track-inputs">
      {shown.map((n, i) => <WidthField key={'field-' + i} value={n} label={L(`Col. ${i + 1} (%)`, `ستون ${i + 1} (٪)`)}
        max={TOTAL_WIDTH - MIN_WIDTH * (widths.length - 1)} commit={value => finish(setTrackWidth(widths, i, value))} />)}
    </div>
    <small>{L('Drag a divider to resize two neighbors. Typing a percentage adjusts the other columns. Minimum 5% each.',
      'مرز را برای تغییر دو ستون کناری بکشید. با وارد کردن درصد، سهم بقیهٔ ستون‌ها هم تغییر می‌کند. حداقل سهم هر ستون ۵٪ است.')}</small>
    <button className="btn btn-ghost btn-sm" type="button" disabled={same(widths, defaults)}
      onClick={() => finish(defaults)}>{L('Equal widths on this device', 'عرض برابر در این دستگاه')}</button>
  </>
}

export default function GridTrackFields({ layout, groupId, L, change }: {
  layout: ColumnLayout; groupId?: string; L: Translate; change: (layout: ColumnLayout) => void
}) {
  const custom = !!layout.breakpoints
  const { preview, device, setDevice } = useGridDevice(custom)
  const count = (layout.tracks ?? DEFAULT_TRACKS)[device]
  const widths = layout.widths?.[device] ?? equalWidths(count)
  const names = { desktop: L('Desktop','دسکتاپ'), tablet: L('Tablet','تبلت'), mobile: L('Phone','موبایل') }
  return <fieldset className="bld-track-sizing" data-track-sizing={groupId ?? 'column'}>
    <legend>{L('Column widths', 'عرض ستون‌های شبکه')}</legend>
    <div className="bld-adv-device" role="group" aria-label={custom
      ? L('Resize by breakpoint', 'تغییر عرض در نقطه‌های شکست') : L('Resize and preview', 'تغییر عرض و پیش‌نمایش')}>
      {(['desktop','tablet','mobile'] as const).map(key => <button key={key} type="button" data-track-device={key}
        aria-pressed={device === key} className={device === key ? 'is-on' : ''}
        onClick={() => setDevice(key)}>{names[key]}</button>)}
    </div>
    {count === 1 ? <small>{L('One column fills the grid.', 'یک ستون تمام عرض شبکه را می‌گیرد.')}</small>
      : <WidthEditor key={device + '-' + count} preview={preview} groupId={groupId} device={device} widths={widths} L={L}
          onChange={values => change(readLayout({ ...layout, widths: { ...layout.widths, [device]: values } }))} />}
  </fieldset>
}
