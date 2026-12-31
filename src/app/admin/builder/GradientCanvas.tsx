'use client'

import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { gradientCss, type Gradient } from '@/modules/site/domain/builder-gradient'
import type { KitColor } from '@/modules/site/domain/builder-kit'
import type { AdvancedStyle } from '@/modules/site/domain/builder-style'

type Point = { x: number; y: number; angle: number }
type Props = {
  bg: string
  bg2: string
  colors?: KitColor[]
  angle: number
  gradient: Gradient
  patch: (change: Partial<AdvancedStyle>, history?: boolean) => void
  L: (en: string, fa: string) => string
}

const percent = (value: number) => Math.max(0, Math.min(100, Math.round(value)))
const degrees = (value: number) => (Math.round(value) + 360) % 360

function position(event: PointerEvent<HTMLButtonElement>, origin: Point, rotate: boolean): Point {
  const rect = event.currentTarget.getBoundingClientRect()
  if (!rect.width || !rect.height) return origin
  const x = event.clientX - rect.left
  const y = event.clientY - rect.top
  if (!rotate) return { ...origin, x: percent(100 * x / rect.width), y: percent(100 * y / rect.height) }
  // CSS gradients start at twelve o'clock. Measure in physical pixels, including in RTL.
  const dx = x - rect.width * origin.x / 100
  const dy = y - rect.height * origin.y / 100
  if (Math.hypot(dx, dy) < 4) return origin
  return { ...origin, angle: degrees(Math.atan2(dx, -dy) * 180 / Math.PI) }
}

export default function GradientCanvas({ bg, bg2, colors, angle, gradient, patch, L }: Props) {
  const hint = useId()
  const [turn, setTurn] = useState(false)
  const [preview, setPreview] = useState<Point>()
  const pointer = useRef<number | null>(null)
  const linear = gradient.kind === 'linear'
  const rotate = linear || (gradient.kind === 'conic' && turn)
  const origin = { angle, x: linear ? 50 : gradient.x, y: linear ? 50 : gradient.y }
  const point = preview ?? origin
  const fill: CSSProperties = {
    backgroundImage: gradientCss(bg, bg2, point.angle, { ...gradient, x: point.x, y: point.y }),
  }
  for (const entry of colors ?? []) {
    if (entry.hex) Object.assign(fill, { ['--bk-' + entry.id]: entry.hex })
  }
  function commit(next: Point) {
    if (rotate) {
      if (next.angle !== angle) patch({ bgAngle: next.angle }, true)
    } else if (next.x !== gradient.x || next.y !== gradient.y) {
      patch({ gradient: { ...gradient, x: next.x, y: next.y } }, true)
    }
  }
  function cancel() {
    pointer.current = null
    setPreview(undefined)
  }
  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Escape' && pointer.current !== null) {
      event.stopPropagation()
      event.preventDefault()
      cancel()
      return
    }
    if (event.metaKey || event.ctrlKey || event.altKey || pointer.current !== null) return
    const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')
    const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')
    if (!dx && !dy) return
    event.preventDefault()
    event.stopPropagation()
    const step = event.shiftKey ? 10 : 1
    commit({ angle: degrees(angle + (dx - dy) * step), x: percent(origin.x + dx * step), y: percent(origin.y + dy * step) })
  }
  const value = rotate ? point.angle + '°' : point.x + '% · ' + point.y + '%'
  return <div className="bld-gradient-canvas">
    {gradient.kind === 'conic' && <div className="bld-gradient-actions">
      <button type="button" className="btn btn-sm" aria-pressed={!turn} onClick={() => setTurn(false)}>{L('Centre', 'مرکز')}</button>
      <button type="button" className="btn btn-sm" data-gradient-turn="" aria-pressed={turn} onClick={() => setTurn(true)}>{L('Angle', 'زاویه')}</button>
    </div>}
    <button type="button" className="bld-gradient-swatch" data-gradient-swatch="" style={fill} dir="ltr"
      aria-label={(rotate ? L('Gradient angle', 'زاویهٔ گرادیان') : L('Gradient centre', 'مرکز گرادیان')) + ' ' + value}
      aria-describedby={hint} onKeyDown={keyDown}
      onClick={event => {
        if (!event.detail && pointer.current === null) commit({ x: 50, y: 50, angle: 135 })
      }}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0 || pointer.current !== null) return
        event.currentTarget.setPointerCapture(event.pointerId)
        pointer.current = event.pointerId
        setPreview(position(event, origin, rotate))
      }}
      onPointerMove={event => {
        if (pointer.current === event.pointerId) setPreview(position(event, origin, rotate))
      }}
      onPointerUp={event => {
        if (pointer.current !== event.pointerId) return
        cancel()
        commit(position(event, origin, rotate))
      }}
      onPointerCancel={cancel} onLostPointerCapture={cancel} onBlur={cancel}>
      <span className="bld-gradient-origin" aria-hidden="true" style={{ left: point.x + '%', top: point.y + '%' }}>
        {gradient.kind !== 'radial' && <span style={{ transform: 'rotate(' + point.angle + 'deg)' }} />}
      </span>
    </button>
    <div className="bld-gradient-help">
      <bdi dir="ltr">{value}</bdi>
      <span id={hint}>{L('Drag or use arrow keys. Shift moves by 10. Enter resets.', 'بکشید یا از کلیدهای جهت استفاده کنید. با Shift ده واحد جابه‌جا کنید. Enter برای بازنشانی است.')}</span>
    </div>
  </div>
}
