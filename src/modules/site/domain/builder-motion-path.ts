import type { MotionTiming } from './builder-motion'

type Pair = [number, number]
export type MotionPathSpec = {
  /** Physical start and cubic controls, in pixels relative to the resting position. */
  points: [Pair, Pair, Pair]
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

export function readMotionPath(input: unknown): MotionPathSpec | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const { points, trigger, duration, delay, range } = input as Record<string, unknown>
  if (!Array.isArray(points) || points.length !== 3 || (trigger !== 'load' && trigger !== 'view')) return
  const [start, a, b] = points.map(point)
  if (!start || !a || !b) return
  const from = Array.isArray(range) ? bounded(range[0], 0, 100, 0) : 0
  const to = Array.isArray(range) ? bounded(range[1], 0, 100, 100) : 100
  return {
    points: [start, a, b], trigger,
    duration: bounded(duration, 100, 3000, 900),
    delay: bounded(delay, 0, 3000, 0),
    range: from < to ? [from, to] : [0, 100],
  }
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

/** Sample the timing curve and geometry together so easing applies once to
 * the complete path. The endpoint is always the element's normal position. */
export function pathFrames(path: MotionPathSpec, easing: NonNullable<MotionTiming['easing']>) {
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
