import { latinDigits } from '@/shared/text/digits'
import { PayError } from './pay'

/** Payer-reported evidence only; never substitutes for the canonical invoice amount. */
export function reportedReceiptAmount(value: unknown, fallback: bigint, allowDifferent: boolean) {
  if (value === undefined) return null
  if (typeof value !== 'string') throw new PayError('مبلغ واریز گزارش‌شده معتبر نیست', 422)
  const raw = latinDigits(value).trim()
  if (!/^[1-9][0-9]{0,18}$/.test(raw)) throw new PayError('مبلغ واقعی واریز را به تومان کامل وارد کنید', 422)
  const amount = BigInt(raw)
  if (amount > 9223372036854775807n || (allowDifferent && amount % 10n !== 0n) || (!allowDifferent && amount !== fallback))
    throw new PayError('مبلغ گزارش‌شده برای این درخواست معتبر نیست', 422)
  return amount
}
