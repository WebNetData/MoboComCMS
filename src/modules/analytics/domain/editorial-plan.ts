import { compact, escapeText, fold } from '@/shared/calendar/ical'
import { redactDiagnosticPath } from '@/shared/diagnostics/redaction'
import { normalizePersian } from '@/shared/text/persian'

export type Topic = { value: string; count: number; match?: { id: number; count: number; section: string } }
const day = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Tehran',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

// Search frequency orders unmatched topics. For matched requests, break ties with supporter count.
export function editorialPlan(topics: Topic[], start: Date, capacity: number) {
  const seen = new Set<string>(),
    requests = new Set<number>()
  if (!Number.isFinite(+start) || ![1, 2, 3].includes(capacity)) return []
  const midnight = Date.parse(day.format(start) + 'T00:00:00Z')
  return topics
    .filter((t) => t.count >= 3 && !/[@\u0000-\u001f]|:\/\/|[0-9۰-۹٠-٩]{6,}/.test(t.value))
    .sort(
      (a, b) =>
        Number(!!b.match) - Number(!!a.match) || b.count - a.count || (b.match?.count ?? 0) - (a.match?.count ?? 0),
    )
    .filter((t) => {
      const key = normalizePersian(t.value)
      if (!key || seen.has(key) || (t.match && requests.has(t.match.id))) return false
      seen.add(key)
      if (t.match) requests.add(t.match.id)
      return true
    })
    .slice(0, 7 * capacity)
    .map((topic, index) => ({
      ...topic,
      date: new Date(midnight + (1 + Math.floor(index / capacity)) * 86400000).toISOString().slice(0, 10),
    }))
}

export function editorialCalendar(rows: ReturnType<typeof editorialPlan>, now: Date) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MoboCom//Editorial//FA', 'CALSCALE:GREGORIAN']
  for (const row of rows) {
    const date = row.date.replaceAll('-', '')
    lines.push(
      'BEGIN:VEVENT',
      'UID:editorial-' + date + '-' + encodeURIComponent(normalizePersian(row.value)) + '@mobocom.net',
      'DTSTAMP:' + compact(now),
      'DTSTART;VALUE=DATE:' + date,
      'SUMMARY:' + escapeText('بازبینی موضوع · ' + row.value),
      'CLASS:PRIVATE',
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    )
  }
  return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n')
}

// Never turn an untrusted analytics report into a redirect or a clickable URL.
function slug(path: string) {
  if (
    !/^\/(?!\/)/.test(path) ||
    /[?#\\\s]/.test(path) ||
    path.length > 260 ||
    /^\/(admin|api|dashboard|auth)(\/|$)/i.test(path)
  )
    return ''
  try {
    const tail = decodeURIComponent(path.split('/').filter(Boolean).at(-1) ?? '')
    if (!/^[\p{L}\p{N}._-]+$/u.test(tail) || tail.length < 5 || !/\p{L}/u.test(tail)) return ''
    return normalizePersian(tail.replace(/[._-]+/g, ' ')).toLowerCase()
  } catch {
    return ''
  }
}

export function suggestReplacement(path: string, pages: { path: string; views: number }[], missing?: ReadonlySet<string>) {
  const key = slug(path)
  if (!key) return null
  const hits = new Set(pages.filter((p) => p.views >= 3 && p.path !== path && slug(p.path) === key
    && !missing?.has(redactDiagnosticPath(p.path))).map((p) => p.path))
  return hits.size === 1 ? [...hits][0] : null
}
