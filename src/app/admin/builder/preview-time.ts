import type { BuilderDoc } from '@/modules/site/domain/builder'
import type { DisplayRule } from '@/modules/site/domain/builder-visibility'
import { displayWindow } from '@/modules/site/domain/builder-weekly'

export function displayBoundaries(doc: BuilderDoc, now = Date.now()) {
  const times = new Map<number, { starts: number; ends: number }>()
  function collect(rule?: DisplayRule) {
    if (!rule) return
    const { start, end } = displayWindow(rule, now)
    if (start >= end) return
    for (const time of [start, end]) {
      if (!Number.isFinite(time) || Math.abs(time) > 8.64e15) continue
      const counts = times.get(time) ?? { starts: 0, ends: 0 }
      if (time === start) counts.starts++
      else counts.ends++
      times.set(time, counts)
    }
  }
  for (const section of doc.sections) {
    collect(section.display)
    for (const column of section.columns) {
      collect(column.display)
      for (const widget of column.widgets) collect(widget.display)
    }
  }
  return [...times].sort(([a], [b]) => a - b)
}

export function localDisplayTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 23)
}

/** Reject invalid wall-clock times, including a gap when daylight saving starts. */
export function readDisplayTime(raw: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?$/.test(raw)) return ''
  const date = new Date(raw)
  if (!Number.isFinite(date.getTime())) return ''
  const expected = raw.length === 16 ? raw + ':00.000' : raw.length === 19 ? raw + '.000' : raw.padEnd(23, '0')
  return localDisplayTime(date) === expected && date.toISOString().length === 24 ? date.toISOString() : ''
}
