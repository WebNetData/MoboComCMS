export const payRefundStatuses = {
  REQUESTED: 'در انتظار بررسی',
  REVIEWING: 'در حال بررسی',
  READY: 'آمادهٔ هماهنگی بازگشت وجه',
  DECLINED: 'درخواست رد شد',
} as const

export type PayRefundStatus = keyof typeof payRefundStatuses
export type PayRefundSummary = { status: PayRefundStatus; decisionNote: string }
export type PayRefundQueueItem = PayRefundSummary & {
  id: string; paymentId: string; order: string; merchant: string; amountRial: string
  reason: string; createdAt: string; version: number
}
