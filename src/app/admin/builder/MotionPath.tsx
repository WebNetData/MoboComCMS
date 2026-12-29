'use client'

import { useId, useRef, useState, type PointerEvent } from 'react'
import { MAX_PATH_SEGMENTS, splitMotionSegment, type MotionPathSpec } from '@/modules/site/domain/builder-motion-path'
import './motion-path.css'

type Props = {
  value?: MotionPathSpec
  onChange: (value: MotionPathSpec | undefined) => void
  L: (en: string, fa: string) => string
}

type Segment = MotionPathSpec['points']
type Point = Segment[number]
type PointIndex = 0 | 1 | 2
const pointIndices = [0, 1, 2] as const
const segmentIndices = Array.from({ length: MAX_PATH_SEGMENTS }, (_, i) => i)
const pointNames = [
  ['Start point', 'نقطهٔ شروع'],
  ['First control point', 'نقطهٔ کنترل اول'],
  ['Second control point', 'نقطهٔ کنترل دوم'],
] as const

const presets: { id: string; label: [string, string]; points: MotionPathSpec['points'] }[] = [
  { id: 'arch', label: ['Arc', 'قوس'], points: [[-90, 45], [-85, -80], [25, -65]] },
  { id: 'swoop', label: ['S curve', 'منحنی S'], points: [[-100, -35], [-70, 95], [85, -85]] },
  { id: 'rise', label: ['Lift', 'بالا آمدن'], points: [[30, 95], [-50, 80], [-30, 18]] },
]

const keyboardDeltas: Record<string, Point> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

const edge = 150
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)))
const coord = (value: number) => clamp(value, -120, 120)
const same = (points: MotionPathSpec['points'], other: MotionPathSpec['points']) =>
  points.every(([x, y], i) => x === other[i][0] && y === other[i][1])
const rest: Point = [0, 0]

function pointName(segment: number, index: PointIndex): readonly [string, string] {
  return segment > 0 && index === 0 ? ['Waypoint', 'نقطهٔ اتصال'] as const : pointNames[index]
}

function curvePath([start, a, b]: Segment, end: Point) {
  return `M ${start.join(' ')} C ${a.join(' ')}, ${b.join(' ')}, ${end.join(' ')}`
}

function NumberField({ field, label, min, max, value, onChange }: {
  field: string
  label: string
  min: number
  max: number
  value: number
  onChange: (value: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return <label className="bld-field">
    <span>{label}</span>
    <input className="input num" type="number" dir="ltr" step={1} min={min} max={max} value={draft ?? value}
      data-path-field={field} onChange={event => setDraft(event.currentTarget.value)}
      onBlur={event => {
        setDraft(null)
        const raw = event.currentTarget.valueAsNumber
        if (!Number.isFinite(raw)) return
        const next = clamp(raw, min, max)
        if (next !== value) onChange(next)
      }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
          event.currentTarget.blur()
          return
        }
        if (event.key === 'Enter') {
          event.preventDefault()
          event.currentTarget.blur()
        }
      }} />
  </label>
}

type Drag = {
  pointer: number
  point: PointIndex
  x: number
  y: number
  scale: Point
  base: MotionPathSpec
  origin: Point
}

function PathDiagram({ value, segments, selected, onPoint, L }: {
  value: MotionPathSpec
  segments: Segment[]
  selected: number
  onPoint: (index: PointIndex, point: Point) => void
  L: Props['L']
}) {
  const plane = useRef<HTMLDivElement>(null)
  const active = useRef<Drag | null>(null)
  const [draft, setDraft] = useState<{ drag: Drag; point: Point } | null>(null)
  const help = useId()
  const points: Segment = [...segments[selected]]
  if (draft && draft.drag.base === value) points[draft.drag.point] = draft.point
  const preview = segments.map((segment, index) => index === selected ? points : segment)
  const [[sx, sy], [ax, ay], [bx, by]] = points
  const end = preview[selected + 1]?.[0] ?? rest
  const context = preview.map((segment, index) => index === selected
    ? ''
    : curvePath(segment, preview[index + 1]?.[0] ?? rest)).join(' ').trim()
  const motion = (event: PointerEvent<HTMLButtonElement>, drag: Drag): Point => {
    return [
      coord(drag.origin[0] + (event.clientX - drag.x) * drag.scale[0]),
      coord(drag.origin[1] + (event.clientY - drag.y) * drag.scale[1]),
    ]
  }
  const cancel = () => { active.current = null; setDraft(null) }
  return <div className="bld-path-diagram">
    <div className="bld-path-plane" dir="ltr" ref={plane}>
      <svg viewBox={`-${edge} -${edge} ${2 * edge} ${2 * edge}`} aria-hidden="true" focusable="false">
        <path className="bld-path-axes" d="M -120 0 H 120 M 0 -120 V 120" />
        {context && <path className="bld-path-context" d={context} />}
        <path className="bld-path-guides" d={`M ${sx} ${sy} L ${ax} ${ay} M ${bx} ${by} L ${end.join(' ')}`} />
        <path className="bld-path-curve" d={curvePath(points, end)} />
        <circle className="bld-path-finish" cx="0" cy="0" r="6" />
      </svg>
      {pointIndices.map(index => {
        const point = points[index]
        const name = pointName(selected, index)
        return <button key={index} type="button" className="bld-path-handle" data-path-field={`point-${index}`}
          data-path-dragging={draft?.drag.point === index ? '' : undefined}
          style={{ left: `${(point[0] + edge) * 50 / edge}%`, top: `${(point[1] + edge) * 50 / edge}%` }}
          aria-label={L(`${name[0]}, X ${point[0]}, Y ${point[1]}`, `${name[1]}، افقی ${point[0].toLocaleString('fa-IR')}، عمودی ${point[1].toLocaleString('fa-IR')}`)}
          aria-describedby={help}
          onPointerDown={event => {
            if (event.button !== 0 || !event.isPrimary) return
            const bounds = plane.current?.getBoundingClientRect()
            if (!bounds?.width || !bounds.height) return
            const scale: Point = [2 * edge / bounds.width, 2 * edge / bounds.height]
            const drag = { scale, pointer: event.pointerId, point: index, x: event.clientX, y: event.clientY, base: value, origin: point }
            active.current = drag
            event.currentTarget.setPointerCapture(event.pointerId)
            setDraft({ drag, point })
          }}
          onPointerMove={event => {
            const drag = active.current
            if (drag?.pointer === event.pointerId) setDraft({ drag, point: motion(event, drag) })
          }}
          onPointerUp={event => {
            const drag = active.current
            if (!drag || drag.pointer !== event.pointerId) return
            const moved = motion(event, drag)
            cancel()
            if (drag.base === value) onPoint(index, moved)
          }}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
          onKeyDown={event => {
            const direction = keyboardDeltas[event.key]
            if (!direction || event.altKey || event.ctrlKey || event.metaKey) return
            event.preventDefault()
            event.stopPropagation()
            const step = event.shiftKey ? 10 : 1
            onPoint(index, [coord(point[0] + step * direction[0]), coord(point[1] + step * direction[1])])
          }}><span aria-hidden="true">{index === 0
          ? selected === 0 ? L('S', 'ش') : L('W', 'ا')
          : index.toLocaleString(L('en-US', 'fa-IR'))}</span></button>
      })}
    </div>
    <p id={help}>{L(
      'Drag a point or use arrow keys. Hold Shift to move by 10 px. The end stays at the element’s original position.',
      'نقطه را بکشید یا از کلیدهای جهت استفاده کنید. با Shift حرکت ۱۰ پیکسلی است. پایان مسیر در جای اصلی عنصر ثابت می‌ماند.',
    )}</p>
  </div>
}

export default function MotionPath({ value, onChange, L }: Props) {
  const [segmentIndex, setSegmentIndex] = useState(0)
  const segmentSelect = useRef<HTMLSelectElement>(null)
  const segments = value ? [value.points, ...(value.segments ?? [])] : []
  const selected = Math.min(segmentIndex, Math.max(0, segments.length - 1))
  const points = segments[selected]
  const matchingPreset = value && segments.length === 1 && presets.find(item => same(value.points, item.points))
  const preset = !value ? '' : matchingPreset ? matchingPreset.id : 'custom'
  const applyPreset = (id: string) => {
    const found = presets.find(item => item.id === id)
    setSegmentIndex(0)
    if (found) {
      const next: MotionPathSpec = {
        trigger: 'load', duration: 900, delay: 0, range: [0, 100],
        ...value, points: found.points,
      }
      delete next.segments
      onChange(next)
    } else if (!id) onChange(undefined)
  }
  const onPoint = (index: PointIndex, point: Point) => {
    if (!value || point.every((entry, axis) => entry === points[index][axis])) return
    const updated: Segment = [...points]
    updated[index] = point
    if (selected === 0) onChange({ ...value, points: updated })
    else onChange({ ...value, segments: segments.slice(1).map((part, index) => index === selected - 1 ? updated : part) })
  }
  const split = () => {
    if (!value) return
    const next = splitMotionSegment(value, selected)
    if (next === value) return
    if (segments.length === MAX_PATH_SEGMENTS - 1) segmentSelect.current?.focus()
    setSegmentIndex(selected + 1)
    onChange(next)
  }
  const removeSegment = () => {
    if (!value || selected === 0) return
    const remaining = segments.slice(1).filter((_, index) => index !== selected - 1)
    const next: MotionPathSpec = { ...value, segments: remaining }
    if (remaining.length === 0) delete next.segments
    if (selected === 1) segmentSelect.current?.focus()
    setSegmentIndex(selected - 1)
    onChange(next)
  }
  return <details className="bld-style bld-motion-path">
    <summary data-path-field="toggle">{L('Motion path', 'مسیر حرکت')}</summary>
    <div className="bld-path-body">
      <label className="bld-field">
        <span>{L('Path preset', 'الگوی مسیر')}</span>
        <select className="select" value={preset} data-path-field="preset" onChange={event => applyPreset(event.currentTarget.value)}>
          <option value="">{L('Off', 'خاموش')}</option>
          {preset === 'custom' && <option value="custom" disabled>{L('Custom path', 'مسیر سفارشی')}</option>}
          {presets.map(item => <option value={item.id} key={item.id}>{L(...item.label)}</option>)}
        </select>
      </label>
      {value && <>
        <div className="bld-path-segments">
          <label className="bld-field">
            <span>{L('Path segment', 'قطعهٔ مسیر')}</span>
            <select ref={segmentSelect} className="select" value={selected} data-path-field="segment"
              onChange={event => setSegmentIndex(Number(event.currentTarget.value))}>
              {segmentIndices.slice(0, segments.length).map(index => <option value={index} key={index}>
                {L(`Segment ${index + 1}`, `قطعهٔ ${(index + 1).toLocaleString('fa-IR')}`)}
              </option>)}
            </select>
          </label>
          <div className="bld-path-actions">
            <button type="button" className="btn btn-ghost btn-sm" data-path-field="split"
              disabled={segments.length >= MAX_PATH_SEGMENTS} onClick={split}>
              {L('Split selected segment', 'تقسیم قطعهٔ انتخاب‌شده')}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" data-path-field="remove-segment"
              disabled={selected === 0} onClick={removeSegment}>
              {L('Remove selected segment', 'حذف قطعهٔ انتخاب‌شده')}
            </button>
          </div>
        </div>
        <PathDiagram key={`diagram-${selected}`} value={value} segments={segments} selected={selected} onPoint={onPoint} L={L} />
        <div className="bld-path-points" key={`points-${selected}`}>
          {pointIndices.map(index => <fieldset key={index}>
            <legend>{L(...pointName(selected, index))}</legend>
            <div className="bld-path-pair">
              <NumberField field={`x-${index}`} label={L('X (px)', 'افقی (پیکسل)')}
                min={-120} max={120} value={points[index][0]} onChange={x => onPoint(index, [x, points[index][1]])} />
              <NumberField field={`y-${index}`} label={L('Y (px)', 'عمودی (پیکسل)')}
                min={-120} max={120} value={points[index][1]} onChange={y => onPoint(index, [points[index][0], y])} />
            </div>
          </fieldset>)}
        </div>
        <label className="bld-field">
          <span>{L('Path trigger', 'زمان اجرای مسیر')}</span>
          <select className="select" value={value.trigger} data-path-field="trigger"
            onChange={event => onChange({ ...value, trigger: event.currentTarget.value === 'view' ? 'view' : 'load' })}>
            <option value="load">{L('When the page loads', 'هنگام بارگیری صفحه')}</option>
            <option value="view">{L('During the layer’s scroll pass', 'هنگام عبور لایه در پیمایش')}</option>
          </select>
        </label>
        {value.trigger === 'load' ? <div className="bld-path-pair">
          <NumberField key="duration" field="duration" label={L('Duration (ms)', 'مدت (میلی‌ثانیه)')} min={100} max={3000}
            value={value.duration} onChange={duration => onChange({ ...value, duration })} />
          <NumberField key="delay" field="delay" label={L('Delay (ms)', 'تأخیر (میلی‌ثانیه)')} min={0} max={3000}
            value={value.delay} onChange={delay => onChange({ ...value, delay })} />
        </div> : <div className="bld-path-pair">
          <NumberField key="range-start" field="range-start" label={L('Start of scroll pass (%)', 'شروع در پیمایش (٪)')}
            min={0} max={value.range[1] - 1} value={value.range[0]} onChange={start => onChange({ ...value, range: [start, value.range[1]] })} />
          <NumberField key="range-end" field="range-end" label={L('End of scroll pass (%)', 'پایان در پیمایش (٪)')}
            min={value.range[0] + 1} max={100} value={value.range[1]} onChange={end => onChange({ ...value, range: [value.range[0], end] })} />
        </div>}
        <div className="bld-path-actions">
          <button type="button" className="btn btn-ghost btn-sm" data-path-field="reset" disabled={preset === 'arch'}
            onClick={() => applyPreset('arch')}>{L('Reset points to arc', 'بازنشانی نقاط به قوس')}</button>
          <button type="button" className="btn btn-ghost btn-sm" data-path-field="remove"
            onClick={() => applyPreset('')}>{L('Remove motion path', 'حذف مسیر حرکت')}</button>
        </div>
      </>}
    </div>
  </details>
}
