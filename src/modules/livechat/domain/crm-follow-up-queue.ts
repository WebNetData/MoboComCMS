import { validFollowUpDay, validFollowUpId, type FollowUpSourceView, type FollowUpStatus } from './crm-follow-ups'
import { latinDigits } from '@/shared/text/digits'

export const FOLLOW_UP_QUEUE_PATH = '/admin/crm/follow-ups'
export const FOLLOW_UP_BUCKET_LABELS = { overdue: 'عقب‌افتاده', today: 'امروز', upcoming: 'آینده' } as const
export type FollowUpBucket = keyof typeof FOLLOW_UP_BUCKET_LABELS
export type FollowUpScope = 'mine' | 'all' | 'unassigned' | number
export type FollowUpQueueQuery = { bucket: FollowUpBucket | 'all'; scope: FollowUpScope; page: number
  status?: FollowUpStatus; query?: string; taskId?: number; from?: string; to?: string; sort?: 'due' | 'recent' }
export type FollowUpCounts = Record<FollowUpBucket, number>
export type FollowUpQueueItem = {
  id: number; customerId: number; customerName: string; title: string; version: number; status: FollowUpStatus
  contextual?: boolean; source?: FollowUpSourceView
  assigneeId: number | null; assigneeName: string; dueDay: string; updatedAt: string; opportunityId?: number | null
}
export type FollowUpQueue = {
  items: FollowUpQueueItem[]; counts: FollowUpCounts; today: string
  canManage: boolean; staff: { id: number; name: string }[]
  page: number; pageCount: number
}

export function followUpQueueQuery(query: Pick<URLSearchParams, 'get'>): FollowUpQueueQuery | null {
  const bucket = query.get('bucket') || 'all'
  const rawScope = query.get('scope') || 'mine'
  const page = Number(query.get('page') || 1)
  const status = query.get('status') || undefined
  const sort = query.get('sort') || undefined
  const search = query.get('q')?.trim() || undefined
  const from = query.get('from') || undefined, to = query.get('to') || undefined
  const scope = rawScope === 'mine' || rawScope === 'all' || rawScope === 'unassigned'
    ? rawScope : /^\d{1,10}$/.test(rawScope) ? Number(rawScope) : null
  if (scope === null || (typeof scope === 'number' && !validFollowUpId(scope))) return null
  if (bucket !== 'all' && bucket !== 'overdue' && bucket !== 'today' && bucket !== 'upcoming') return null
  if (!Number.isSafeInteger(page) || page < 1 || page > 1_000_000) return null
  if ((status !== undefined && status !== 'OPEN' && status !== 'DONE' && status !== 'CANCELLED') ||
    (sort !== undefined && sort !== 'due' && sort !== 'recent') || (search && (search.length > 100 || /[\u0000-\u001f]/.test(search))) ||
    (from && !validFollowUpDay(from)) || (to && !validFollowUpDay(to)) || (from && to && from > to)) return null
  const digits = search ? latinDigits(search.replace(/^#/, '')) : ''
  const taskId = /^\d{1,10}$/.test(digits) && validFollowUpId(Number(digits)) ? Number(digits) : undefined
  return { scope, bucket, page, ...(status ? { status } : {}), ...(sort ? { sort } : {}), ...(search ? { query: search } : {}),
    ...(taskId ? { taskId } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) }
}
