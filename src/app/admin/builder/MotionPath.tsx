'use client'

import { useId, useRef, useState, type PointerEvent } from 'react'
import { MAX_PATH_SEGMENTS, splitMotionSegment, transformMotionPath, type PathTransform, type MotionPathSpec } from '@/modules/site/domain/builder-motion-path'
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

const presets: { id: string; label: [string, string]; points: Segment; segments?: Segment[] }[] = [
  { id: 'arch', label: ['Arc', 'قوس'], points: [[-90, 45], [-85, -80], [25, -65]] },
  { id: 'swoop', label: ['S curve', 'منحنی S'], points: [[-100, -35], [-70, 95], [85, -85]] },
  { id: 'rise', label: ['Lift', 'بالا آمدن'], points: [[30, 95], [-50, 80], [-30, 18]] },
  { id: 'wave', label: ['Double wave', 'موج دوتایی'], points: [[-120, 0], [-100, -80], [-80, -80]],
    segments: [[[-60, 0], [-40, 80], [-20, 80]]] },
  { id: 'bounce', label: ['Three bounces', 'سه پرش'], points: [[-120, 0], [-100, -108], [-80, -108]],
    segments: [[[-60, 0], [-48, -54], [-36, -54]], [[-24, 0], [-16, -22], [-8, -22]]] },
  { id: 'orbit', label: ['Full circle', 'دایرهٔ کامل'], points: [[0, 0], [-28, 0], [-50, -22]],
    segments: [[[-50, -50], [-50, -78], [-28, -100]], [[0, -100], [28, -100], [50, -78]], [[50, -50], [50, -22], [28, 0]]] },
]

const keyboardDeltas: Record<string, Point> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

/** Derive the viewport from committed points so dragging never moves the axes under the pointer. */
function pathViewport(segment: Segment, end: Point, zoom: boolean) {
  if (!zoom) return { left: -150, top: -150, size: 300 }
  const shape = [...segment, end]
  const xs = shape.map(point => point[0]), ys = shape.map(point => point[1])
  const width = Math.max(...xs) - Math.min(...xs)
  const height = Math.max(...ys) - Math.min(...ys)
  const size = Math.min(300, Math.max(48, Math.max(width, height) * 1.5))
  const origin = (min: number, span: number) => Math.max(-150, Math.min(150 - size, min + (span - size) / 2))
  return { left: origin(Math.min(...xs), width), top: origin(Math.min(...ys), height), size }
}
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
  const [zoom, setZoom] = useState(false)
  const active = useRef<Drag | null>(null)
  const [draft, setDraft] = useState<{ drag: Drag; point: Point } | null>(null)
  const help = useId()
  const points: Segment = [...segments[selected]]
  if (draft && draft.drag.base === value) points[draft.drag.point] = draft.point
  const preview = segments.map((segment, index) => index === selected ? points : segment)
  const [[sx, sy], [ax, ay], [bx, by]] = points
  const end = preview[selected + 1]?.[0] ?? rest
  const { left, top, size } = pathViewport(segments[selected], end, zoom)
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
    <button type="button" className="btn btn-ghost btn-sm" data-path-field="zoom" aria-pressed={zoom}
      onClick={() => setZoom(current => !current)}>
      {L('Zoom to segment', 'بزرگ‌نمایی قطعه')}
    </button>
    <div className="bld-path-plane" dir="ltr" ref={plane}>
      <svg viewBox={`${left} ${top} ${size} ${size}`} aria-hidden="true" focusable="false">
        <path className="bld-path-axes" d="M -120 0 H 120 M 0 -120 V 120" />
        {context && <path className="bld-path-context" d={context} />}
        <path className="bld-path-guides" d={`M ${sx} ${sy} L ${ax} ${ay} M ${bx} ${by} L ${end.join(' ')}`} />
        <path className="bld-path-curve" d={curvePath(points, end)} />
        <circle className="bld-path-finish" cx="0" cy="0" r={size / 50} />
      </svg>
      {pointIndices.map(index => {
        const point = points[index]
        const name = pointName(selected, index)
        return <button key={index} type="button" className="bld-path-handle" data-path-field={`point-${index}`}
          data-path-dragging={draft?.drag.point === index ? '' : undefined}
          style={{ left: `${(point[0] - left) * 100 / size}%`, top: `${(point[1] - top) * 100 / size}%` }}
          aria-label={L(`${name[0]}, X ${point[0]}, Y ${point[1]}`, `${name[1]}، افقی ${point[0].toLocaleString('fa-IR')}، عمودی ${point[1].toLocaleString('fa-IR')}`)}
          aria-describedby={help}
          onPointerDown={event => {
            if (event.button !== 0 || !event.isPrimary) return
            const bounds = plane.current?.getBoundingClientRect()
            if (!bounds?.width || !bounds.height) return
            const scale: Point = [size / bounds.width, size / bounds.height]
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

const operations: { action: PathTransform; label: [string, string] }[] = [
  { action: 'flip-x', label: ['Flip horizontally', 'قرینهٔ افقی'] },
  { action: 'flip-y', label: ['Flip vertically', 'قرینهٔ عمودی'] },
  { action: 'turn-left', label: ['Turn left 90°', '۹۰ درجه چپ'] },
  { action: 'turn-right', label: ['Turn right 90°', '۹۰ درجه راست'] },
  { action: 'reverse', label: ['Reverse direction', 'معکوس کردن جهت'] },
]

function PathTools({ value, onChange, L }: { value: MotionPathSpec; onChange: (path: MotionPathSpec, reverse: boolean) => void; L: Props['L'] }) {
  const help = useId()
  const reverse = transformMotionPath(value, 'reverse')
  const fit = reverse.scale < 1
  const size = Math.round(reverse.scale * 100)
  return <fieldset className="bld-path-tools">
    <legend>{L('Entire path', 'کل مسیر')}</legend>
    <div>
      {operations.map(({ action, label }) => {
        const reversing = action === 'reverse'
        return <button key={action} className="btn btn-ghost btn-sm" type="button" data-path-field={action}
          aria-describedby={reversing && fit ? help : undefined}
          onClick={() => onChange(reversing ? reverse.path : transformMotionPath(value, action).path, reversing)}>
          {reversing && fit ? L(`Reverse and fit to ${size}%`, `معکوس و کوچک‌سازی به ${size.toLocaleString('fa-IR')}٪`) : L(...label)}
        </button>
      })}
    </div>
    {fit && <p id={help}>{L('Reversing this path needs a smaller curve to keep the end fixed and all points within 120 px.',
      'برای ثابت ماندن نقطهٔ پایان و حفظ همهٔ نقاط در محدودهٔ ۱۲۰ پیکسل، مسیر معکوس کوچک‌تر می‌شود.')}</p>}
  </fieldset>
}

export default function MotionPath({ value, onChange, L }: Props) {
  const [segmentIndex, setSegmentIndex] = useState(0)
  const segmentSelect = useRef<HTMLSelectElement>(null)
  const segments = value ? [value.points, ...(value.segments ?? [])] : []
  const selected = Math.min(segmentIndex, Math.max(0, segments.length - 1))
  const points = segments[selected]
  const matchingPreset = value && presets.find(item => {
    const parts = [item.points, ...(item.segments ?? [])]
    return parts.length === segments.length && parts.every((part, i) => same(part, segments[i]))
  })
  const preset = !value ? '' : matchingPreset ? matchingPreset.id : 'custom'
  const applyPreset = (id: string) => {
    const found = presets.find(item => item.id === id)
    setSegmentIndex(0)
    if (found) {
      const next: MotionPathSpec = {
        trigger: 'load', duration: 900, delay: 0, range: [0, 100],
        ...value, points: found.points,
      }
      if (found.segments) next.segments = found.segments
      else delete next.segments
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
        <PathTools value={value} L={L} onChange={(path, reverse) => {
          if (reverse) setSegmentIndex(segments.length - 1 - selected)
          onChange(path)
        }} />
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
