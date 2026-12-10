import { latinDigits } from '@/shared/text/digits'

export type ServiceFilters = { q: string; visibility: string; pricing: string; work: string; sort: string }

function matchesService(query: string, row: { id: number; slug: string }, name: string) {
  const search = latinDigits(query.trim()).toLowerCase()
  const digits = search.replace(/^#/, '')
  if (/^\d+$/.test(digits)) return row.id === Number(digits)
  return !search || [name, row.slug].some(value => latinDigits(value).toLowerCase().includes(search))
}

type FormEntry = { id: number; title: string; slug: string; published: boolean; paid: boolean; work: { OPEN: number; IN_PROGRESS: number } }
type StoreEntry = { id: number; name: string; slug: string; active: boolean; openAmount: boolean; waiting: number }
export const formWaiting = (row: FormEntry) => row.work.OPEN + row.work.IN_PROGRESS

export function visibleFormServices<T extends FormEntry>(rows: readonly T[], filters: ServiceFilters) {
  const visible = rows.filter(row => matchesService(filters.q, row, row.title)
    && (!filters.visibility || row.published === (filters.visibility === 'active'))
    && (!filters.pricing || row.paid === (filters.pricing === 'paid'))
    && (!filters.work || (formWaiting(row) > 0) === (filters.work === 'waiting')))
  if (filters.sort === 'waiting') visible.sort((a, b) => formWaiting(b) - formWaiting(a))
  return visible
}

export function visibleStoreServices<T extends StoreEntry>(rows: readonly T[], filters: ServiceFilters) {
  const visible = rows.filter(row => matchesService(filters.q, row, row.name)
    && (!filters.visibility || row.active === (filters.visibility === 'active'))
    && (!filters.pricing || row.openAmount === (filters.pricing === 'open'))
    && (!filters.work || (row.waiting > 0) === (filters.work === 'waiting')))
  if (filters.sort === 'waiting') visible.sort((a, b) => b.waiting - a.waiting)
  return visible
}
