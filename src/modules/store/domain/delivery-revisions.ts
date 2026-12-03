export const MAX_DELIVERY_VERSIONS = 50
export const DELIVERY_CORRECTION_REASONS = {
  INCORRECT_VALUE: 'اصلاح اطلاعات تحویل',
  INCOMPLETE: 'تکمیل نتیجهٔ قبلی',
  FILE_REPLACED: 'جایگزینی فایل',
  CLARIFICATION: 'توضیح تکمیلی',
  OTHER: 'اصلاحیهٔ دیگر',
} as const
export type DeliveryCorrectionReason = keyof typeof DELIVERY_CORRECTION_REASONS
export const correctionReason = (value: unknown): value is DeliveryCorrectionReason => typeof value === 'string' && Object.hasOwn(DELIVERY_CORRECTION_REASONS, value)

/** Fail closed: never let malformed stored metadata select arbitrary file rows. */
export function revisionFileIds(raw: string): number[] {
  try {
    const values: unknown = JSON.parse(raw)
    return Array.isArray(values) && values.length <= 20 && values.every(value => Number.isSafeInteger(value) && value > 0) ? [...new Set(values)] : []
  } catch { return [] }
}
