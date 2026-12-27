const clockFormat = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })
export const fullDate = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'short', timeStyle: 'medium' })

// A malformed legacy lease must not take down the rest of the health report.
export function clock(value: string | null | undefined, format = clockFormat) {
  const ms = value ? Date.parse(value) : NaN
  return Number.isFinite(ms) ? format.format(ms) : 'زمان نامعتبر'
}
