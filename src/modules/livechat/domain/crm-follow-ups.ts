export const FOLLOW_UP_STATUS = {
  OPEN: 'در انتظار پیگیری', DONE: 'انجام شد', CANCELLED: 'لغو شد',
} as const
export type FollowUpStatus = keyof typeof FOLLOW_UP_STATUS
export const followUpSourceLabels = { order: 'سفارش', payment: 'پرداخت', ticket: 'تیکت', repair: 'خدمات و تعمیرات', hosting: 'سرویس ابری' } as const
export type FollowUpSourceKind = keyof typeof followUpSourceLabels
export type FollowUpSource = { kind: FollowUpSourceKind; id: number }
export type FollowUpSourceView = FollowUpSource & { href: string }
export function isFollowUpSourceKind(value: unknown): value is FollowUpSourceKind {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(followUpSourceLabels, value)
}

export type FollowUp = {
  id: number
  title: string
  dueDay: string
  status: FollowUpStatus
  assigneeId: number | null
  assigneeName: string
  version: number
  mayEdit: boolean
  mayCancel?: boolean
  contextual?: boolean
  source?: FollowUpSourceView
  result?: string
}
export type FollowUpList = {
  rows: FollowUp[]
  staff: { id: number; name: string }[]
  ownId: number
  mayAssign: boolean
  today: string
  hasMore: boolean
}

export function validFollowUpId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2_147_483_647
}

export function validFollowUpDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[2-9]\d{3}-\d\d-\d\d$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}
