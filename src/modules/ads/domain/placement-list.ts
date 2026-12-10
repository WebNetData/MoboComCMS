import { normalizePersian } from '@/shared/text/persian'

type PlacementFilter = { q: string; state: string; device: string; kind: string; sort: string }
type PlacementSummary = { id: number; key: string; name: string; active: boolean; device: string; kind: string; impressions: number; fillRate: number | null }

export function filterPlacements<T extends PlacementSummary>(rows: T[], filters: PlacementFilter) {
  const q = normalizePersian(filters.q.slice(0, 100))
  const matches = rows.filter(row => (
    (!q || normalizePersian(row.key).includes(q) || normalizePersian(row.name).includes(q)) &&
    (!filters.state || row.active === (filters.state === 'active')) &&
    (!filters.device || row.device === filters.device) &&
    (!filters.kind || row.kind === filters.kind)
  ))
  if (filters.sort === 'impressions') matches.sort((a, b) => b.impressions - a.impressions || a.id - b.id)
  if (filters.sort === 'fill') matches.sort((a, b) => (a.fillRate ?? Infinity) - (b.fillRate ?? Infinity) || a.id - b.id)
  return matches
}
