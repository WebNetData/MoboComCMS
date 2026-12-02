export type ExpertWorkSource = 'store' | 'form'

export const EXPERT_WORK_LIMITS = { min: 1, max: 43_200 }
export const EXPERT_WORK_POLICY = { claimMinutes: 60, replyMinutes: 120, deliveryMinutes: 1440 }
export const EXPERT_WORK_POLICY_FIELDS = ['claimMinutes', 'replyMinutes', 'deliveryMinutes'] as const
export const EXPERT_WORK_VIEWS = ['all', 'available', 'mine', 'waiting', 'overdue', 'followup'] as const

export type ExpertWorkView = typeof EXPERT_WORK_VIEWS[number]
export type ExpertWorkPolicy = typeof EXPERT_WORK_POLICY
export type ExpertWorkDeadline = 'claim' | 'reply' | 'delivery' | 'followup'
export type ExpertWorkStaff = { id: number; name: string }

export type ExpertWorkQueue = {
  policy: ExpertWorkPolicy
  revision: string
  manager: boolean
  items: {
    id: number
    formId: number | null
    title: string
    href: string
    assignee: string | null
    assigneeId: number | null
    mine: boolean
    ticket: 'OPEN' | 'PENDING' | 'CLOSED' | null
    deadlines: { kind: ExpertWorkDeadline; dueAt: string; overdue: boolean; paused: boolean }[]
    staff?: ExpertWorkStaff[]
  }[]
  nextAfter: number | null
}

export function isExpertWorkMinute(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= EXPERT_WORK_LIMITS.min && value <= EXPERT_WORK_LIMITS.max
}

export function normalizeExpertWorkPolicy(input: unknown): ExpertWorkPolicy {
  const value = input as Partial<ExpertWorkPolicy> | null
  const settings = { ...EXPERT_WORK_POLICY }
  for (const field of EXPERT_WORK_POLICY_FIELDS) {
    const minutes = value?.[field]
    if (isExpertWorkMinute(minutes)) settings[field] = minutes
  }
  return settings
}
