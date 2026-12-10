import { latinDigits } from '@/shared/text/digits'
import { tehranDay } from '@/shared/time/day'

export type RevisionSummary = { version: number; changed: string[]; source: string; by: string; at: string }

export function filterRevisionSummaries(rows: RevisionSummary[], filters: { version: string; source: string; day: string; sort: string }) {
  const version = latinDigits(filters.version.trim()).replace(/^#/, '')
  const matches = rows.filter(row => (
    (!version || /^\d+$/.test(version) && row.version === Number(version)) &&
    (!filters.source || row.source === filters.source) &&
    (!filters.day || tehranDay(new Date(row.at)) === filters.day)
  ))
  return filters.sort === 'oldest' ? matches.reverse() : matches
}
