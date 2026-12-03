import { legacyNumber, toMinor } from '@/shared/money'

export class PriceScheduleError extends Error { constructor(message: string, readonly status = 400) { super(message) } }
export type ScheduledPrice = { priceMinor: bigint; compareAtMinor: bigint; memberPriceMinor: bigint; activate: boolean; runAt: Date; requestKey: string; expected: string; variantId: number | null }
export function scheduledPrice(input: Record<string, unknown>, currency: string): ScheduledPrice {
  try {
    const priceMinor = toMinor(String(input.price ?? ''), currency), compareAtMinor = input.compareAt === '' || input.compareAt == null ? 0n : toMinor(String(input.compareAt), currency), memberPriceMinor = input.memberPrice === '' || input.memberPrice == null ? 0n : toMinor(String(input.memberPrice), currency)
    if ([priceMinor, compareAtMinor, memberPriceMinor].some(value => value > BigInt(Number.MAX_SAFE_INTEGER)) || priceMinor <= 0n || compareAtMinor < 0n || compareAtMinor > 0n && compareAtMinor <= priceMinor || memberPriceMinor < 0n || memberPriceMinor >= priceMinor) throw new Error()
    legacyNumber(priceMinor, currency)
    const variantId = input.variantId == null || input.variantId === '' ? null : Number(input.variantId)
    const runAt = new Date(String(input.runAt || ''))
    if (variantId !== null && (!Number.isSafeInteger(variantId) || variantId < 1 || variantId > 2147483647) || !Number.isFinite(runAt.getTime()) || typeof input.requestKey !== 'string' || !/^[a-f0-9-]{36}$/i.test(input.requestKey) || typeof input.expected !== 'string' || !/^[a-f0-9]{64}$/.test(input.expected) || typeof input.activate !== 'boolean') throw new Error()
    if (input.activate && variantId === null) throw new Error()
    return { priceMinor, compareAtMinor, memberPriceMinor, runAt, variantId, requestKey: input.requestKey, expected: input.expected, activate: input.activate }
  } catch { throw new PriceScheduleError('قیمت‌ها، طرح، زمان یا نسخهٔ برنامه معتبر نیست') }
}
