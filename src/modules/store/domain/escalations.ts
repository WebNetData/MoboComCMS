export const ESCALATION_KINDS = { REVIEW: 'بررسی مدیر', CHANGE_EXPERT: 'درخواست تغییر کارشناس' } as const
export const ESCALATION_REASONS = { WAITING_TOO_LONG: 'انتظار طولانی برای رسیدگی', COMMUNICATION: 'نیاز به هماهنگی بهتر', SPECIALIST_CHANGE: 'نیاز به کارشناس دیگر', REVIEW_NEEDED: 'نیاز به بررسی روند سفارش' } as const
export const ESCALATION_RESOLUTIONS = { KEEP_SPECIALIST: 'ادامهٔ رسیدگی با کارشناس فعلی', ALREADY_HANDLED: 'موضوع از مسیر موجود پیگیری شد', NO_CHANGE_NEEDED: 'تغییر کارشناس تأیید نشد', CONTACT_IN_THREAD: 'ادامهٔ هماهنگی در گفت‌وگوی سفارش', EXPERT_CHANGED: 'سفارش به کارشناس دیگری سپرده شد' } as const
export type EscalationView = {
  id: number; version: number
  kind: keyof typeof ESCALATION_KINDS; reason: keyof typeof ESCALATION_REASONS
  status: 'REQUESTED' | 'RESOLVED' | 'REASSIGNED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED'
  createdAt: string; expiresAt: string; decidedAt: string | null
  resolution: keyof typeof ESCALATION_RESOLUTIONS | null
}
export type OrderEscalationsView = {
  version: 1; asOf: string; canRequest: boolean; canDecide: boolean; canReassign: boolean
  current: { assigneeId: number | null; workVersion: number | null } | null
  requests: EscalationView[]
  candidates: { id: number; name: string }[]
}
