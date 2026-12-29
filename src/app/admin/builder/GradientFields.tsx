'use client'

import { useId, useRef, type ComponentType, type CSSProperties } from 'react'
import type { KitColor } from '@/modules/site/domain/builder-kit'
import { gradientCss, type Gradient } from '@/modules/site/domain/builder-gradient'
import type { AdvancedStyle } from '@/modules/site/domain/builder-style'
import './gradient-fields.css'

type L = (en: string, fa: string) => string
type ColourProps = {
  label: string
  value: string | undefined
  L: L
  clearable?: boolean
  onChange: (next: string | undefined) => void
}
type Props = {
  bg: string
  bg2: string
  angle?: number
  gradient?: Gradient
  colors?: KitColor[]
  Colour: ComponentType<ColourProps>
  patch: (change: Partial<AdvancedStyle>, history?: boolean) => void
  L: L
}

const defaultGradient: Gradient = { kind: 'linear', x: 50, y: 50, stops: [] }
const kinds = ['linear', 'radial', 'conic'] as const
const kindLabels: Record<Gradient['kind'], [string, string]> = {
  linear: ['Linear', 'خطی'],
  radial: ['Radial', 'شعاعی'],
  conic: ['Conic', 'مخروطی'],
}

function widestGap(stops: Gradient['stops']) {
  let widest = { from: 0, width: 0, index: 0 }
  const positions = [0, ...stops.map(stop => stop.at), 100]
  for (let index = 0; index < positions.length - 1; index++) {
    const from = positions[index]
    const width = positions[index + 1] - from
    if (width > widest.width) widest = { from, width, index }
  }
  return widest
}

function GradientRange({ label, value, unit, min, max, control, onChange, L }: {
  label: string
  value: number
  unit: '%' | '°'
  min: number
  max: number
  control: 'angle' | 'x' | 'y' | number
  onChange: (value: number) => void
  L: L
}) {
  const text = unit === '%'
    ? (value / 100).toLocaleString(L('en-US', 'fa-IR'), { style: 'percent' })
    : value.toLocaleString(L('en-US', 'fa-IR')) + '°'
  const hook = typeof control === 'number' ? { 'data-gradient-position': control } : { ['data-gradient-' + control]: '' }
  return <label className="bld-field bld-gradient-range">
    <span>{label} <bdi aria-hidden="true">{text}</bdi></span>
    <input type="range" dir="ltr" min={min} max={max} step={1} value={value} aria-valuetext={text}
      disabled={min === max} {...hook} onChange={event => onChange(event.currentTarget.valueAsNumber)} />
  </label>
}

export default function GradientFields({ bg, bg2, angle = 135, gradient = defaultGradient, colors, Colour, patch, L }: Props) {
  const title = useId()
  const editor = useRef<HTMLElement>(null)
  const { kind, x, y, stops } = gradient
  const update = (change: Partial<Gradient>, history = false) => patch({ gradient: { ...gradient, ...change } }, history)
  const swatch = { backgroundImage: gradientCss(bg, bg2, angle, gradient) } as CSSProperties
  for (const entry of colors ?? []) {
    if (entry.hex) Object.assign(swatch, { ['--bk-' + entry.id]: entry.hex })
  }

  function focusStop(index: number) {
    requestAnimationFrame(() => {
      const field = editor.current?.querySelector<HTMLInputElement>('[data-gradient-position="' + index + '"]:not(:disabled)')
      const remove = editor.current?.querySelector<HTMLButtonElement>('[data-gradient-remove="' + index + '"]')
      const add = editor.current?.querySelector<HTMLButtonElement>('[data-gradient-add]')
      const destination = field ?? remove ?? add
      destination?.focus()
    })
  }

  function addStop() {
    if (stops.length >= 4) return
    const gap = widestGap(stops)
    const at = gap.from + Math.floor(gap.width / 2)
    const color = stops[gap.index - 1]?.color ?? bg
    update({ stops: [...stops.slice(0, gap.index), { at, color }, ...stops.slice(gap.index)] }, true)
    focusStop(gap.index)
  }

  function removeStop(index: number) {
    update({ stops: stops.filter((_, i) => i !== index) }, true)
    focusStop(Math.min(index, stops.length - 2))
  }

  function setStop(index: number, change: Partial<Gradient['stops'][number]>) {
    update({ stops: stops.map((stop, i) => i === index ? { ...stop, ...change } : stop) })
  }

  function reverse() {
    const reversed = stops.slice().reverse().map(stop => ({ color: stop.color, at: 100 - stop.at }))
    patch({ bg: bg2, bg2: bg, gradient: { ...gradient, stops: reversed } }, true)
  }

  return <section className="bld-gradient-fields" data-gradient-editor="" aria-labelledby={title} ref={editor}>
    <h4 id={title}>{L('Gradient', 'گرادیان')}</h4>
    <div className="bld-gradient-swatch" data-gradient-swatch="" style={swatch} aria-hidden="true" />
    <label className="bld-field"><span>{L('Gradient type', 'نوع گرادیان')}</span>
      <select className="select" value={kind} data-gradient-kind="" onChange={event => {
        const next = event.currentTarget.value
        if (kinds.includes(next as Gradient['kind'])) update({ kind: next as Gradient['kind'] }, true)
      }}>
        {kinds.map(item => <option key={item} value={item}>{L(...kindLabels[item])}</option>)}
      </select>
    </label>
    {kind !== 'radial' && <GradientRange label={L('Angle', 'زاویه')} value={angle} unit="°" min={0} max={360}
      control="angle" onChange={bgAngle => patch({ bgAngle })} L={L} />}
    {kind !== 'linear' && <div className="bld-gradient-centre">
      <GradientRange label={L('Centre from the left', 'مرکز از چپ')} value={x} unit="%" min={0} max={100}
        control="x" onChange={x => update({ x })} L={L} />
      <GradientRange label={L('Centre from the top', 'مرکز از بالا')} value={y} unit="%" min={0} max={100}
        control="y" onChange={y => update({ y })} L={L} />
    </div>}
    <fieldset className="bld-gradient-stops">
      <legend>{L('Intermediate colour stops', 'نقاط میانی رنگ')}</legend>
      {stops.map((stop, index) => {
        const position = (index + 1).toLocaleString(L('en-US', 'fa-IR'))
        return <div className="bld-gradient-stop" key={index} data-gradient-stop={index}>
          <Colour label={L('Stop colour ' + position, 'رنگ نقطهٔ ' + position)} value={stop.color} L={L} clearable={false}
            onChange={color => { if (color) setStop(index, { color }) }} />
          <GradientRange label={L('Position of stop ' + position, 'جایگاه نقطهٔ ' + position)} value={stop.at}
            unit="%" min={(stops[index - 1]?.at ?? 0) + 1} max={(stops[index + 1]?.at ?? 100) - 1}
            control={index} onChange={at => setStop(index, { at })} L={L} />
          <button type="button" className="btn btn-ghost btn-sm" data-gradient-remove={index}
            aria-label={L('Remove stop ' + position, 'حذف نقطهٔ ' + position)} onClick={() => removeStop(index)}>
            {L('Remove stop', 'حذف نقطه')}
          </button>
        </div>
      })}
      <div className="bld-gradient-actions">
        <button type="button" className="btn btn-ghost btn-sm" data-gradient-add="" onClick={addStop} disabled={stops.length >= 4}>
          {L('Add stop', 'افزودن نقطه')}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" data-gradient-reverse="" onClick={reverse}>
          {L('Reverse gradient', 'معکوس کردن گرادیان')}
        </button>
        {stops.length > 0 && <button type="button" className="btn btn-ghost btn-sm" data-gradient-reset=""
          onClick={() => { update({ stops: [] }, true); focusStop(-1) }}>{L('Keep only two colours', 'بازگشت به دو رنگ')}</button>}
      </div>
    </fieldset>
  </section>
}
