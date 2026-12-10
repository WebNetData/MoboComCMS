import { latinDigits } from '@/shared/text/digits'

export type SlaWindow = 'attention' | 'overdue' | 'soon'
export type SlaOwner = 'all' | 'mine' | 'unassigned'

export function readSlaDeskFilters(params: URLSearchParams) {
  const window = params.get('window') ?? 'attention'
  const owner = params.get('owner') ?? 'all'
  const page = Number(params.get('page') ?? 1)
  const department = params.get('department') || 'ALL'
  const status = params.get('status') || 'ALL'
  const query = latinDigits((params.get('q') ?? '').trim().slice(0, 100))
  if ((window !== 'attention' && window !== 'overdue' && window !== 'soon') ||
    (owner !== 'all' && owner !== 'mine' && owner !== 'unassigned') ||
    !/^[\w-]{1,60}$/.test(department) || !['ALL', 'OPEN', 'PENDING', 'CLOSED'].includes(status) ||
    !Number.isSafeInteger(page) || page < 1 || page > 1000) return null
  const ticketId = /^\d{1,10}$/.test(query) && Number(query) > 0 && Number(query) <= 2_147_483_647 ? Number(query) : undefined
  return { window, owner, page, department, status, query, ticketId }
}
