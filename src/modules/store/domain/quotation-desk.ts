import { latinDigits } from '@/shared/text/digits'

export const quotationDeskStatuses = {
  OPEN: 'باز و معتبر', EXPIRED: 'منقضی', CONVERTED: 'متصل به سفارش', CANCELLED: 'لغوشده',
} as const
export type QuotationDeskStatus = keyof typeof quotationDeskStatuses
export type QuotationDeskFilter = { query: string; id?: number; status?: QuotationDeskStatus; expiring: boolean; page: number }

export function readQuotationDeskFilter(params: URLSearchParams): QuotationDeskFilter | null {
  const query = params.get('q')?.trim() ?? ''
  const status = params.get('status') || undefined
  const expiry = params.get('expiry')
  const page = Number(params.get('page') ?? 1)
  if (query.length > 100 || /[\u0000-\u001f]/.test(query) || (status && !Object.hasOwn(quotationDeskStatuses, status)) ||
    (expiry !== null && expiry !== 'soon') || !Number.isSafeInteger(page) || page < 1 || page > 1000) return null
  const digits = latinDigits(query.replace(/^#/, ''))
  const id = /^\d{1,10}$/.test(digits) && Number(digits) > 0 && Number(digits) <= 2_147_483_647 ? Number(digits) : undefined
  return { query, id, status: status as QuotationDeskStatus | undefined, expiring: expiry === 'soon', page }
}
