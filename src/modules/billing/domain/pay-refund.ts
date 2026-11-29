export const payRefundStatuses = {
  REQUESTED: 'در انتظار بررسی',
  REVIEWING: 'در حال بررسی',
  READY: 'آمادهٔ هماهنگی بازگشت وجه',
  FUNDED: 'مبلغ رزرو شد؛ در انتظار ثبت انتقال',
  COMPLETED: 'بازگشت وجه ثبت شد',
  RELEASED: 'درخواست بسته شد؛ انتقال انجام نشد',
  DECLINED: 'درخواست رد شد',
} as const

export type PayRefundStatus = keyof typeof payRefundStatuses
export type PayRefundSummary = { status: PayRefundStatus; decisionNote: string }
export type PayRefundQueueItem = PayRefundSummary & {
  id: string; paymentId: string; order: string; merchant: string; amountRial: string
  reason: string; createdAt: string; version: number
  execution: { amountRial: string; transferReference: string | null; completedAt: string | null; releasedAt: string | null } | null
  releaseNote: string
  executionBlock: 'ASSET' | 'SELF' | 'OPERATOR' | null
  requiresHandover: boolean
}
export const activePayRefundStatuses: PayRefundStatus[] = ['REQUESTED', 'REVIEWING', 'READY', 'FUNDED']
