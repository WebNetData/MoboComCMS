import {compact,escapeText,fold} from '@/shared/calendar/ical'
type Renewal = { id: number | string; dueAt: string; label: string }
// UTC calendar entries never include invoices, payment links or credentials.
export function renewalCalendar(rows: Renewal[], days: number, now = new Date()) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MoboCom//Cloud//FA', 'CALSCALE:GREGORIAN']
  const seen = new Set<string>()
  for (const row of rows) {
    const due = new Date(row.dueAt)
    if (!Number.isFinite(+due) || due <= now) continue
    const uid = 'renewal-' + encodeURIComponent(String(row.id)) + '-' + compact(due) + '@cloud.mobocom.net'
    if (seen.has(uid)) continue
    seen.add(uid)
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + uid,
      'DTSTAMP:' + compact(now),
      'DTSTART:' + compact(due),
      'SUMMARY:' + escapeText('تمدید سرویس · ' + row.label),
      'CLASS:PRIVATE',
    )
    if ([1, 3, 7].includes(days) && +due - days * 86400000 > +now)
      lines.push(
        'BEGIN:VALARM',
        'TRIGGER:-P' + days + 'D',
        'ACTION:DISPLAY',
        'DESCRIPTION:Cloud renewal',
        'END:VALARM',
      )
    lines.push('END:VEVENT')
  }
  if (!seen.size) return null
  return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n')
}
