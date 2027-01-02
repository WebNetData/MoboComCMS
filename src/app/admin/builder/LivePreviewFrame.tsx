'use client'

import { useEffect, useId, useRef, useState, type RefObject } from 'react'

import { PREVIEW_MAX_WIDTH, PREVIEW_MIN_WIDTH, PREVIEW_WIDTH, readWidth } from './preview-width'
import './live-preview-width.css'
import IntervalPreview from './IntervalPreview'
import { useKit } from './kit-panel'

type Device = keyof typeof PREVIEW_WIDTH
type L = (en: string, fa: string) => string

function ViewportWidth({ device, width, onWidth, L }: {
  device: Device; width: number; onWidth: (width: number) => void; L: L
}) {
  const initial = { device, width, text: null as string | null, invalid: false }
  const [draft, setDraft] = useState(initial)
  const current = draft.device === device && draft.width === width ? draft : initial
  if (current !== draft) setDraft(initial)
  const hint = useId()
  const kit = useKit()
  const locale = L('en-US', 'fa-IR')
  const number = (value: number) => value.toLocaleString(locale, { useGrouping: false })
  const min = number(PREVIEW_MIN_WIDTH), max = number(PREVIEW_MAX_WIDTH)
  const commit = (next: number) => {
    if (!Number.isInteger(next) || next < PREVIEW_MIN_WIDTH || next > PREVIEW_MAX_WIDTH) {
      setDraft(previous => ({ ...previous, invalid: true }))
      return
    }
    setDraft(initial)
    if (next !== width) onWidth(next)
  }
  const apply = () => {
    if (current.text !== null) commit(readWidth(current.text))
  }

  return <div className="bld-preview-width">
    <label className="bld-preview-width-label">
      <span>{L('Viewport width (px)', 'عرض پیش‌نمایش (پیکسل)')}</span>
      <input type="text" dir="ltr" inputMode="numeric" autoComplete="off" className="input num" maxLength={12}
        data-preview-width-input="" value={current.text ?? String(width)}
        aria-invalid={current.invalid || undefined} aria-describedby={current.invalid ? hint : undefined}
        onChange={event => setDraft({ ...initial, text: event.currentTarget.value })}
        onBlur={apply}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            setDraft(initial)
          } else if (event.key === 'Enter') {
            event.preventDefault()
            apply()
          } else if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && !event.altKey && !event.ctrlKey && !event.metaKey) {
            event.preventDefault()
            const edited = current.text === null ? width : readWidth(current.text)
            const value = Number.isInteger(edited) ? edited : width
            const next = value + (event.key === 'ArrowUp' ? 1 : -1)
            commit(Math.min(PREVIEW_MAX_WIDTH, Math.max(PREVIEW_MIN_WIDTH, next)))
          }
        }} />
    </label>
    <input type="range" dir="ltr" min={PREVIEW_MIN_WIDTH} max={PREVIEW_MAX_WIDTH} step={1} value={width}
      data-preview-width-range="" aria-label={L('Adjust viewport width', 'تنظیم عرض پیش‌نمایش')}
      aria-valuetext={L(`${number(width)} pixels`, `${number(width)} پیکسل`)}
      onChange={event => commit(event.currentTarget.valueAsNumber)} />
    <IntervalPreview intervals={kit?.intervals} width={width} onWidth={commit} L={L} />
    {current.invalid && <p className="bld-preview-width-error" id={hint} role="alert" data-preview-width-error="">
      {L(`Enter a whole number from ${min} to ${max}.`, `عددی صحیح از ${min} تا ${max} وارد کنید.`)}
    </p>}
  </div>
}

/** Real CSS viewport width at a fitted zoom; narrowing the editor does not turn desktop into mobile. */
export default function LivePreviewFrame({ device, src, frameRef, title, width, onWidth, L }: {
  device: Device; src: string; frameRef: RefObject<HTMLIFrameElement | null>; title: string
  width: number; onWidth: (width: number) => void; L: L
}) {
  const stage = useRef<HTMLDivElement>(null), [size, setSize] = useState({ width: 600, height: 600 }), [zoom, setZoom] = useState('fit')
  useEffect(() => {
    if (!stage.current) return
    const observer = new ResizeObserver(([entry]) => { if (entry) setSize({ width: Math.max(1, entry.contentRect.width - 16), height: Math.max(240, entry.contentRect.height - 16) }) })
    observer.observe(stage.current); return () => observer.disconnect()
  }, [])
  const scale = zoom === 'fit' ? Math.min(1, size.width / width) : Number(zoom)
  const height = Math.max(280, size.height / scale)
  return <>
    <div className="bld-zoom-row">
      <ViewportWidth device={device} width={width} onWidth={onWidth} L={L} />
      <label className="bld-preview-zoom">
        {L('Zoom', 'بزرگ‌نمایی')}
        <select className="select" value={zoom} data-preview-zoom="" onChange={event => setZoom(event.target.value)}>
          <option value="fit">{L('Fit canvas', 'اندازهٔ مناسب بوم')}</option>
          <option value="0.5">{L('50%', '۵۰٪')}</option>
          <option value="0.75">{L('75%', '۷۵٪')}</option>
          <option value="1">{L('100%', '۱۰۰٪')}</option>
        </select>
      </label>
      <span className="bld-preview-scale" dir="ltr">{width}px · {Math.round(scale * 100)}%</span>
    </div>
    <div ref={stage} className={`bld-preview-stage is-${device}`} data-preview-width={width}>
      <div className="bld-preview-size" style={{ width: width * scale, height: height * scale }}>
        <iframe ref={frameRef} className="bld-preview-frame" style={{ inlineSize: width, blockSize: height, transform: `scale(${scale})` }}
          src={src} title={title} />
      </div>
    </div>
  </>
}
