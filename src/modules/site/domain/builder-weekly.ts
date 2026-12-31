/** Sunday = 0. Times and the fixed UTC offset are in minutes.
 * The selected day is always the start day, including overnight runs. */
export type WeeklyWindow = { from: number; until: number }
export type WeeklyDisplay = { days: number[]; from: number; until: number; offset: number; windows?: WeeklyWindow[] }

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

export function readWeeklyDisplay(raw: unknown): WeeklyDisplay {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid weekly display')
  const { days, from, until, offset, windows } = raw as Record<string, unknown>
  if (!Array.isArray(days) || !days.length || days.length > 7 || new Set(days).size !== days.length
    || !days.every(day => integer(day, 0, 6)) || !integer(offset, -720, 840) || offset % 15 !== 0) throw new Error('Invalid weekly display')
  const list = windows === undefined ? [{ from, until }]
    : Array.isArray(windows) && windows.length > 0 && windows.length <= 4 ? windows : null
  if (!list || !list.every(item => item && typeof item === 'object' && integer(item.from, 0, 1439) && integer(item.until, 0, 1439))) {
    throw new Error('Invalid weekly display')
  }
  const sorted = list.map(item => ({ from: item.from, until: item.until })).sort((a, b) => a.from - b.from || a.until - b.until)
  if (new Set(sorted.map(item => item.from + ':' + item.until)).size !== sorted.length) throw new Error('Invalid weekly display')
  const first = sorted[0]
  return { days: [...days].sort((a, b) => a - b), from: first.from, until: first.until, offset,
    ...(sorted.length > 1 ? { windows: sorted } : {}) }
}

const minute = 60_000
const day = 1440 * minute
const week = 7 * day

/** Current or next run. Equal start and end times mean one full day.
 * Find the next end for each weekday, then take the earliest run. */
function weeklyWindow(rule: WeeklyDisplay, now: number) {
  const windows = rule.windows ?? [{ from: rule.from, until: rule.until }]
  let start = Infinity, activeDuration = 0
  for (const weekday of rule.days) for (const window of windows) {
    const duration = (window.until - window.from + (window.until <= window.from ? 1440 : 0)) * minute
    // 1970-01-01 was a Thursday. Avoid the server and viewer's local zones.
    const first = (weekday - 4) * day + (window.from - rule.offset) * minute
    const occurrence = Math.floor((now - first - duration) / week) + 1
    const candidate = first + occurrence * week
    if (candidate < start) { start = candidate; activeDuration = duration }
  }
  return { start, end: start + activeDuration }
}

/** One interval for rendering, preview boundaries and guest cache lifetime. */
export function displayWindow(rule: { startsAt?: string; endsAt?: string; weekly?: WeeklyDisplay }, now: number) {
  const start = rule.startsAt ? Date.parse(rule.startsAt) : -Infinity
  const end = rule.endsAt ? Date.parse(rule.endsAt) : Infinity
  if (!rule.weekly) return { start, end }
  const run = weeklyWindow(rule.weekly, Math.max(now, start))
  return { start: Math.max(start, run.start), end: Math.min(end, run.end) }
}
