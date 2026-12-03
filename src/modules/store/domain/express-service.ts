export type ExpressTerms = {
  startWithinMinutes: number
  surchargeMinor: string
  requirements: string
}
export const EXPRESS_HOLD_MINUTES = 20

export function expressHoldUntil(now: Date, expertAvailableUntil: Date) {
  const normalTtl = now.getTime() + EXPRESS_HOLD_MINUTES * 60_000
  const expiry = Math.min(normalTtl, expertAvailableUntil.getTime())
  if (!Number.isFinite(expiry) || expiry <= now.getTime()) return null
  return new Date(expiry)
}

export function expressStartDeadline(paidAt: Date, terms: ExpressTerms) {
  return new Date(paidAt.getTime() + terms.startWithinMinutes * 60_000)
}

const TERM_KEYS = new Set(['startWithinMinutes', 'surchargeMinor', 'requirements'])

/** Manager-provided terms for an express start. Currency comes from the priced product. */
export function expressTerms(raw: unknown): ExpressTerms {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).some(key => !TERM_KEYS.has(key))) {
    throw new Error('ساختار شرایط سرویس فوری معتبر نیست')
  }
  const { startWithinMinutes, surchargeMinor, requirements } = raw as Record<string, unknown>
  if (typeof startWithinMinutes !== 'number' || !Number.isSafeInteger(startWithinMinutes) || startWithinMinutes < 15 || startWithinMinutes > 1440) {
    throw new Error('مهلت شروع سرویس فوری باید بین ۱۵ دقیقه تا ۲۴ ساعت باشد')
  }
  if (typeof surchargeMinor !== 'string' || !/^[1-9]\d{0,11}$/.test(surchargeMinor)) {
    throw new Error('هزینهٔ سرویس فوری باید مبلغی مثبت با واحد پول محصول باشد')
  }
  if (typeof requirements !== 'string' || requirements.length > 700) throw new Error('پیش‌نیازهای سرویس فوری بیش از حد طولانی است')
  const clean = requirements.replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim()
  if (!clean) throw new Error('پیش‌نیازهای شروع سرویس فوری را وارد کنید')
  return { startWithinMinutes, surchargeMinor, requirements: clean }
}
