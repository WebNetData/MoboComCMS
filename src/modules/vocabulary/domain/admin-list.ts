import { normalizePersian } from '@/shared/text/persian'

const byName = new Intl.Collator('fa', { numeric: true, sensitivity: 'base' })
type Filters = { q: string; active: string; used: string; sort: string }

export function filterVocabularyList<T extends { id: number; code: string; name: string; nameEn: string; active: boolean; uses: number }>(rows: T[], filters: Filters) {
  const q = normalizePersian(filters.q.slice(0, 100))
  const matches = rows.filter(row => (
    (!q || [row.code, row.name, row.nameEn].some(value => normalizePersian(value).includes(q))) &&
    (!filters.active || row.active === (filters.active === 'yes')) &&
    (!filters.used || (row.uses > 0) === (filters.used === 'yes'))
  ))
  if (filters.sort === 'uses') matches.sort((a, b) => b.uses - a.uses || a.id - b.id)
  if (filters.sort === 'name') matches.sort((a, b) => byName.compare(a.name, b.name) || a.id - b.id)
  return matches
}
