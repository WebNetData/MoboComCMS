const LOCAL_DATE = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/
const OFFSET_SUFFIX = /(?:Z|[+-]\d{2}:\d{2})$/
const FIXED_OFFSET = /^[+-](?:[01]\d|2[0-3]):[0-5]\d$/
const COUNTDOWN_DATE_LIMIT = 40 // Matches the countdown until property in builder.ts.

const FIXED_OFFSET_MINUTES = [
  ...Array.from({ length: 27 }, (_, index) => (index - 12) * 60),
  -570, -210, -150, 210, 270, 330, 345, 390, 525, 570, 630, 765, 825,
].filter(minutes => minutes !== 0).sort((a, b) => a - b)

function fixedOffsetOption(minutes: number) {
  const absolute = Math.abs(minutes)
  const hours = String(Math.floor(absolute / 60)).padStart(2, '0')
  const remainder = String(absolute % 60).padStart(2, '0')
  const value = `${minutes < 0 ? '-' : '+'}${hours}:${remainder}`
  const persianOffset = value.replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)])
  return value === '+03:30'
    ? { value, en: `UTC${value} · Tehran`, fa: `UTC${persianOffset} · تهران` }
    : { value, en: `UTC${value}`, fa: `UTC${persianOffset}` }
}

export const COUNTDOWN_OFFSETS = [
  { value: 'legacy', en: 'Use visitor local time (legacy)', fa: 'زمان محلی بازدیدکننده (قدیمی)' },
  { value: 'Z', en: 'UTC', fa: 'UTC' },
  ...FIXED_OFFSET_MINUTES.map(fixedOffsetOption),
] as const

function isCalendarDate(local: string) {
  const match = LOCAL_DATE.exec(local)
  if (!match || match[0] !== local) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return year > 0 && day <= monthDays[month - 1]
}

function isCountdownOffset(offset: string) {
  return offset === 'Z' || offset === 'legacy' || (offset.length === 6 && FIXED_OFFSET.test(offset))
}

export function splitCountdownDate(value: string): { local: string; offset: string; raw?: string } {
  if (!value) return { local: '', offset: 'Z' }
  const suffix = OFFSET_SUFFIX.exec(value)
  const offset = suffix?.[0] ?? 'legacy'
  const local = suffix ? value.slice(0, suffix.index) : value
  if (value !== value.trim() || !isCalendarDate(local) || !isCountdownOffset(offset)) {
    return { local: '', offset: 'Z', raw: value }
  }
  return { local, offset }
}

export function joinCountdownDate(local: string, offset: string) {
  if (!isCalendarDate(local) || !isCountdownOffset(offset)) return ''
  const value = offset === 'legacy' ? local : `${local.length === 16 ? `${local}:00` : local}${offset}`
  return value.length <= COUNTDOWN_DATE_LIMIT ? value : ''
}
