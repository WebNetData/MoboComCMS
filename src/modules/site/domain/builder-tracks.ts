import type { Tracks } from './builder-layout'

export type TrackWidths = Partial<Record<keyof Tracks, number[]>>
export const TOTAL_WIDTH = 1000
export const MIN_WIDTH = 50

/** Integer tenths of one percent, measured after removing the grid gaps. */
export function equalWidths(count: number) {
  const part = Math.floor(TOTAL_WIDTH / count)
  return Array.from({ length: count }, (_, i) => part + Number(i < TOTAL_WIDTH % count))
}

export function validWidths(raw: unknown, count: number): raw is number[] {
  return count >= 2 && count <= 12 && Array.isArray(raw) && raw.length === count
    && Array.from(raw).every(n => Number.isInteger(n) && n >= MIN_WIDTH && n <= TOTAL_WIDTH)
    && raw.reduce((sum, n) => sum + n, 0) === TOTAL_WIDTH
}

export function readWidths(raw: unknown, counts: Tracks): TrackWidths | undefined {
  if (!raw || typeof raw !== 'object') return
  const out: TrackWidths = {}
  for (const device of ['desktop','tablet','mobile'] as const) {
    const values = (raw as Record<string, unknown>)[device]
    if (!validWidths(values, counts[device])) continue
    const defaults = equalWidths(counts[device])
    if (values.some((n, i) => n !== defaults[i])) out[device] = values.slice()
  }
  return Object.keys(out).length ? out : undefined
}

export function trackTemplate(count: number, widths?: number[]) {
  return validWidths(widths, count)
    ? widths.map(n => `minmax(0,${n}fr)`).join(' ')
    : `repeat(${count},minmax(0,1fr))`
}

export function moveDivider(widths: number[], index: number, delta: number) {
  if (!Number.isInteger(index) || index < 0 || index + 1 >= widths.length || !Number.isFinite(delta)) return widths
  const step = Math.max(MIN_WIDTH - widths[index], Math.min(widths[index + 1] - MIN_WIDTH, Math.round(delta)))
  if (!step) return widths
  const result = widths.slice()
  result[index] += step
  result[index + 1] -= step
  return result
}

/** Redistribute the remaining space proportionally, reserving a minimum for every track. */
export function setTrackWidth(widths: number[], index: number, value: number) {
  if (widths.length < 2 || !Number.isInteger(index) || index < 0 || index >= widths.length || !Number.isFinite(value)) return widths
  const available = TOTAL_WIDTH - MIN_WIDTH * (widths.length - 1)
  const target = Math.max(MIN_WIDTH, Math.min(available, Math.round(value)))
  if (target === widths[index]) return widths
  const previous = available - widths[index]
  let used = 0, assigned = 0
  return widths.map((width, i) => {
    if (i === index) return target
    used += previous ? width - MIN_WIDTH : 1
    const cumulative = Math.round((available - target) * used / (previous || widths.length - 1))
    const part = cumulative - assigned
    assigned = cumulative
    return MIN_WIDTH + part
  })
}
