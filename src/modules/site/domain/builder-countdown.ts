const LOCAL_DATE = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})$/
const DATE_WITH_OFFSET = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::\d{2})?(Z|[+-]\d{2}:\d{2})?$/

export const COUNTDOWN_OFFSETS = [
  { value: 'legacy', en: 'Use visitor local time (legacy)', fa: 'زمان محلی بازدیدکننده (قدیمی)' },
  { value: 'Z', en: 'UTC', fa: 'UTC' },
  { value: '+03:30', en: 'UTC+03:30 · Tehran', fa: 'UTC+۰۳:۳۰ · تهران' },
  { value: '+04:30', en: 'UTC+04:30 · Kabul', fa: 'UTC+۰۴:۳۰ · کابل' },
  { value: '+05:30', en: 'UTC+05:30 · Delhi', fa: 'UTC+۰۵:۳۰ · دهلی' },
  { value: '+08:00', en: 'UTC+08:00 · Singapore', fa: 'UTC+۰۸:۰۰ · سنگاپور' },
  { value: '-05:00', en: 'UTC-05:00 · New York', fa: 'UTC-۰۵:۰۰ · نیویورک' },
] as const

export type CountdownOffset = typeof COUNTDOWN_OFFSETS[number]['value']

export function splitCountdownDate(value: string) {
  const raw = String(value || '').trim()
  const match = DATE_WITH_OFFSET.exec(raw)
  return {
    local: match?.[1] || '',
    // New countdowns use UTC until an editor chooses a different offset. A
    // stored value without an offset stays legacy visitor-local time.
    offset: (match?.[2] || (raw ? 'legacy' : 'Z')) as CountdownOffset,
  }
}

export function joinCountdownDate(local: string, offset: string) {
  if (!LOCAL_DATE.test(local)) return ''
  return offset === 'legacy' || !offset ? local : `${local}:00${offset}`
}
