import { parseIsoDay } from '@/shared/time/jalali'
import { tehranDay } from '@/shared/time/day'
import { ShippingError } from '@/modules/shipping/domain/shipping'

export const FAILED_ATTEMPT = 'DELIVERY_FAILED'
export const RETRY_PLANNED = 'REDELIVERY_SCHEDULED'
export const REDELIVERY_EVENTS = [FAILED_ATTEMPT, RETRY_PLANNED]
export const ATTEMPT_REASONS = {
  RECIPIENT_UNAVAILABLE: 'گیرنده در دسترس نبود',
  ADDRESS_ISSUE: 'نشانی نیاز به بررسی داشت',
  CARRIER_DELAY: 'حمل‌کننده نتوانست تحویل دهد',
  OTHER: 'علت دیگری از طرف حمل‌کننده ثبت شد',
} as const

export function parseRedelivery(input: Record<string, unknown>) {
  const requestKey = typeof input.requestKey === 'string' ? input.requestKey.toLowerCase() : ''
  const version = Number(input.version)
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(requestKey) || !Number.isSafeInteger(version) || version < 1) {
    throw new ShippingError('شناسهٔ عملیات یا نسخهٔ بسته معتبر نیست', 400)
  }
  if (input.action === 'failure' && typeof input.reason === 'string' && Object.hasOwn(ATTEMPT_REASONS, input.reason)) {
    return { status: FAILED_ATTEMPT, note: ATTEMPT_REASONS[input.reason as keyof typeof ATTEMPT_REASONS], retryDay: null, requestKey, version }
  }
  const day = typeof input.retryDay === 'string' ? input.retryDay : ''
  if (input.action === 'reschedule' && parseIsoDay(day)) {
    return { status: RETRY_PLANNED, note: '', retryDay: day, requestKey, version }
  }
  throw new ShippingError('علت تلاش یا تاریخ برآورد مراجعهٔ دوباره معتبر نیست', 400)
}

export function validRetryDay(day: string, now: Date) {
  return day >= tehranDay(now) && day <= tehranDay(new Date(now.getTime() + 30 * 86400_000))
}
