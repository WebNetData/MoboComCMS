import type { MotionTiming } from './builder-motion'

type Pair = [number, number]
type Segment = [Pair, Pair, Pair]
export const MAX_PATH_SEGMENTS = 4
export type MotionPathSpec = {
  /** Physical start and cubic controls, in pixels relative to the resting position. */
  points: Segment
  /** Subsequent starts double as the preceding segment's end. */
  segments?: Segment[]
  trigger: 'load' | 'view'
  duration: number
  delay: number
  range: Pair
}

function bounded(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback
}

function point(raw: unknown): Pair | undefined {
  if (!Array.isArray(raw) || raw.length !== 2 || !Number.isFinite(raw[0]) || !Number.isFinite(raw[1])) return
  return [bounded(raw[0], -120, 120, 0), bounded(raw[1], -120, 120, 0)]
}

function segment(points: unknown): Segment | undefined {
  if (!Array.isArray(points) || points.length !== 3) return
  const [start, a, b] = points.map(point)
  if (start && a && b) return [start, a, b]
}

export function readMotionPath(input: unknown): MotionPathSpec | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const { points, trigger, duration, delay, range, segments } = input as Record<string, unknown>
  const first = segment(points)
  if (!first || (trigger !== 'load' && trigger !== 'view')) return
  const extra: Segment[] = []
  if (segments !== undefined) {
    if (!Array.isArray(segments) || segments.length >= MAX_PATH_SEGMENTS) return
    for (const raw of segments) {
      const next = segment(raw)
      if (!next) return
      extra.push(next)
    }
  }
  const from = Array.isArray(range) ? bounded(range[0], 0, 100, 0) : 0
  const to = Array.isArray(range) ? bounded(range[1], 0, 100, 100) : 100
  return {
    points: first, ...(extra.length && { segments: extra }), trigger,
    duration: bounded(duration, 100, 3000, 900),
    delay: bounded(delay, 0, 3000, 0),
    range: from < to ? [from, to] : [0, 100],
  }
}

export type PathTransform = 'flip-x' | 'flip-y' | 'turn-left' | 'turn-right' | 'reverse'

/** The final point is always the resting position. Reversing the complete
 * control polygon swaps both the curves and each pair of handles. Translate
 * it to finish at rest, then fit uniformly only if the editor limits require it. */
export function transformMotionPath(path: MotionPathSpec, action: PathTransform) {
  const points = [path.points, ...(path.segments ?? [])].flat()
  const [ox, oy] = path.points[0]
  if (action === 'reverse') {
    points.push([0, 0])
    points.reverse().pop()
  }
  const moved = points.map(([x, y]): Pair => {
    switch (action) {
      case 'reverse': return [x - ox, y - oy]
      case 'flip-x': return [-x, y]
      case 'flip-y': return [x, -y]
      case 'turn-left': return [y, -x]
      case 'turn-right': return [-y, x]
    }
  })
  const extent = Math.max(120, ...moved.flat().map(Math.abs))
  const scale = 120 / extent
  const fit = (n: number) => Math.sign(n) * Math.round(Math.abs(n) * scale) || 0
  const adjusted = moved.map(([x, y]): Pair => [fit(x), fit(y)])
  const segmentAt = (i: number): Segment => [adjusted[i], adjusted[i + 1], adjusted[i + 2]]
  const result = { ...path, points: segmentAt(0) }
  if (path.segments) result.segments = path.segments.map((_, i) => segmentAt(3 * (i + 1)))
  return { path: result, scale }
}

const midpoint = (a: Pair, b: Pair): Pair => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
const pixel = ([x, y]: Pair): Pair => [Math.round(x), Math.round(y)]

/** Split at t=0.5. Round only the final controls to the editor's pixel grid. */
export function splitMotionSegment(path: MotionPathSpec, index: number): MotionPathSpec {
  const parts = [path.points, ...(path.segments ?? [])]
  if (!Number.isInteger(index) || !parts[index] || parts.length >= MAX_PATH_SEGMENTS) return path
  const [start, a, b] = parts[index]
  const left = midpoint(start, a), center = midpoint(a, b), right = midpoint(b, parts[index + 1]?.[0] ?? [0, 0])
  const first = midpoint(left, center), last = midpoint(center, right)
  parts.splice(index, 1, [start, pixel(left), pixel(first)], [pixel(midpoint(first, last)), pixel(last), pixel(right)])
  return { ...path, points: parts[0], segments: parts.slice(1) }
}

const curves: Record<NonNullable<MotionTiming['easing']>, [number, number, number, number]> = {
  linear: [1 / 3, 1 / 3, 2 / 3, 2 / 3],
  ease: [.25, .1, .25, 1],
  'ease-in': [.42, 0, 1, 1],
  'ease-out': [0, 0, .58, 1],
  'ease-in-out': [.42, 0, .58, 1],
}

function cubic(t: number, start: number, a: number, b: number, end: number) {
  const u = 1 - t
  return Math.round((u ** 3 * start + 3 * u ** 2 * t * a + 3 * u * t ** 2 * b + t ** 3 * end) * 100) / 100
}

/** Invert the global timing curve at each geometric sample, including every
 * shared endpoint. Rounding progress before inversion would move the joins. */
function timeFor(progress: number, [x1, y1, x2, y2]: number[]) {
  if (progress === 0 || progress === 1) return progress * 100
  let low = 0, high = 1
  for (let i = 0; i < 20; i++) {
    const t = (low + high) / 2, u = 1 - t
    const value = 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3
    if (value < progress) low = t
    else high = t
  }
  return cubic((low + high) / 2, 0, 100 * x1, 100 * x2, 100)
}

// Only timing offsets are shared (three segment counts and five curves).
// Geometry, widget IDs and generated CSS stay local to the document.
const offsets = new Map<string, number[]>()
function joinedFrames(parts: Segment[], easing: keyof typeof curves) {
  const name = 'br-path-' + parts.flat(2).join('_') + '-' + easing
  const steps = 16
  const count = steps * parts.length
  const key = easing + ':' + count
  const times = offsets.get(key) ?? Array.from({ length: count }, (_, i) => timeFor(i / count, curves[easing]))
  offsets.set(key, times)
  const frames = parts.flatMap((part, index) => {
    const [start, a, b] = part
    const end = parts[index + 1]?.[0] ?? [0, 0]
    return Array.from({ length: steps }, (_, i) => {
      const time = times[index * steps + i]
      const x = cubic(i / steps, start[0], a[0], b[0], end[0])
      const y = cubic(i / steps, start[1], a[1], b[1], end[1])
      return `${time}%{translate:${x}px ${y}px}`
    })
  })
  return { name, css: `@keyframes ${name}{${frames.join('')}100%{translate:0px 0px}}` }
}

/** Sample the timing curve and geometry together so easing applies once to
 * the complete path. The endpoint is always the element's normal position. */
export function pathFrames(path: MotionPathSpec, easing: NonNullable<MotionTiming['easing']>) {
  if (path.segments?.length) return joinedFrames([path.points, ...path.segments], easing)
  const [start, a, b] = path.points
  const [x1, y1, x2, y2] = curves[easing]
  const name = 'br-path-' + path.points.flat().join('_') + '-' + easing
  const frames = Array.from({ length: 25 }, (_, i) => {
    const t = i / 24
    const time = cubic(t, 0, 100 * x1, 100 * x2, 100)
    const progress = cubic(t, 0, 100 * y1, 100 * y2, 100) / 100
    const x = cubic(progress, start[0], a[0], b[0], 0)
    const y = cubic(progress, start[1], a[1], b[1], 0)
    return `${time}%{translate:${x}px ${y}px}`
  })
  return { name, css: `@keyframes ${name}{${frames.join('')}}` }
}
