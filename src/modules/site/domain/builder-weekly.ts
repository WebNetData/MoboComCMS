/** Sunday = 0. Times and the fixed UTC offset are in minutes.
 * The selected day is always the start day, including overnight runs. */
export type WeeklyWindow = { from: number; until: number }
export type WeeklyDisplay = { days: number[]; from: number; until: number; offset: number; timeZone?: string; windows?: WeeklyWindow[] }

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

export function readWeeklyDisplay(raw: unknown): WeeklyDisplay {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid weekly display')
  const { days, from, until, offset, timeZone, windows } = raw as Record<string, unknown>
  if (!Array.isArray(days) || !days.length || days.length > 7 || new Set(days).size !== days.length
    || !days.every(day => integer(day, 0, 6)) || !integer(offset, -720, 840) || offset % 15 !== 0) throw new Error('Invalid weekly display')
  if (timeZone !== undefined) {
    if (typeof timeZone !== 'string' || timeZone.length > 64) throw new Error('Invalid weekly time zone')
    if (!supportedTimeZones.has(timeZone)) throw new Error('Invalid weekly time zone')
  }
  const list = windows === undefined ? [{ from, until }]
    : Array.isArray(windows) && windows.length > 0 && windows.length <= 4 ? windows : null
  if (!list || !list.every(item => item && typeof item === 'object' && integer(item.from, 0, 1439) && integer(item.until, 0, 1439))) {
    throw new Error('Invalid weekly display')
  }
  const sorted = list.map(item => ({ from: item.from, until: item.until })).sort((a, b) => a.from - b.from || a.until - b.until)
  if (new Set(sorted.map(item => item.from + ':' + item.until)).size !== sorted.length) throw new Error('Invalid weekly display')
  const first = sorted[0]
  return { days: [...days].sort((a, b) => a - b), from: first.from, until: first.until, offset,
    ...(timeZone ? { timeZone } : {}),
    ...(sorted.length > 1 ? { windows: sorted } : {}) }
}

const minute = 60_000
const day = 1440 * minute
const week = 7 * day
const supportedTimeZones = new Set<string>(
  (Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone') ?? [],
)

/** Current or next run. Equal start and end times mean one full day.
 * Find the next end for each weekday, then take the earliest run. */
function weeklyWindow(rule: WeeklyDisplay, now: number) {
  const windows = rule.windows ?? [{ from: rule.from, until: rule.until }]
  if (rule.timeZone) return zonedWeeklyWindow(rule, windows, now)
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

type ZonedParts = { year: number; month: number; day: number; hour: number; minute: number; weekday: number }
const weekdayNumbers = new Map([['Sunday', 0], ['Monday', 1], ['Tuesday', 2], ['Wednesday', 3],
  ['Thursday', 4], ['Friday', 5], ['Saturday', 6]])
function zonedParts(timestamp: number, timeZone: string): ZonedParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'long',
  }).formatToParts(new Date(timestamp))
  const read = (type: string) => Number(parts.find(part => part.type === type)?.value)
  return { year: read('year'), month: read('month'), day: read('day'), hour: read('hour'), minute: read('minute'),
    weekday: weekdayNumbers.get(parts.find(part => part.type === 'weekday')?.value ?? '') ?? 0 }
}
function shiftDate(date: ZonedParts, days: number): ZonedParts {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + days))
  return { ...date, year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() }
}
function zonedStamp(date: ZonedParts, minutes: number, timeZone: string) {
  const target = Date.UTC(date.year, date.month - 1, date.day, Math.floor(minutes / 60), minutes % 60)
  let guess = target
  for (let attempt = 0; attempt < 4; attempt++) {
    const local = zonedParts(guess, timeZone)
    guess += target - Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute)
  }
  return guess
}
function zonedWeeklyWindow(rule: WeeklyDisplay, windows: WeeklyWindow[], now: number) {
  const local = zonedParts(now, rule.timeZone!)
  let start = Infinity, activeDuration = 0
  for (const weekday of rule.days) for (const window of windows) {
    let date = shiftDate(local, (weekday - local.weekday + 7) % 7)
    let candidate = zonedStamp(date, window.from, rule.timeZone!)
    let finish = zonedStamp(window.until <= window.from ? shiftDate(date, 1) : date, window.until, rule.timeZone!)
    if (finish <= now) {
      date = shiftDate(date, 7)
      candidate = zonedStamp(date, window.from, rule.timeZone!)
      finish = zonedStamp(window.until <= window.from ? shiftDate(date, 1) : date, window.until, rule.timeZone!)
    }
    if (candidate < start) { start = candidate; activeDuration = finish - candidate }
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
