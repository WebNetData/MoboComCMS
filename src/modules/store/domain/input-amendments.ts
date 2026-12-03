import type { OrderAnswer } from '@/modules/store/domain/order-inputs'

export const INPUT_AMENDMENT_REASONS = { TYPO: 'اصلاح اشتباه تایپی', DESTINATION: 'اصلاح حساب مقصد', REGION: 'اصلاح منطقه', OTHER: 'اصلاح مشخصات دیگر' } as const
export type InputAmendmentReason = keyof typeof INPUT_AMENDMENT_REASONS
export const MAX_INPUT_AMENDMENTS = 10
export const editableAnswer = (answer: OrderAnswer) => ['text', 'textarea', 'email', 'url'].includes(answer.kind)

export function amendmentChanges(input: unknown): Record<string, string> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('مشخصات پیشنهادی معتبر نیست')
  const entries = Object.entries(input)
  if (!entries.length || entries.length > 12) throw Error('دست‌کم یک مشخصه و حداکثر ۱۲ مشخصه را انتخاب کنید')
  return Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => {
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(key) || typeof value !== 'string' || value.length > 2000 || /[\u0000-\u001f\u007f]/u.test(value.replace(/\r?\n/g, ''))) throw Error('متن یا کلید مشخصات معتبر نیست')
    return [key, value.trim()]
  }))
}

/** Use the purchased answer vocabulary; a later catalog form is not authoritative. */
export function amendedAnswers(original: OrderAnswer[], changes: Record<string, string>): OrderAnswer[] {
  const allowed = new Map(original.filter(editableAnswer).map(answer => [answer.key, answer]))
  if (Object.keys(changes).some(key => !allowed.has(key))) throw Error('فقط مشخصات غیرمحرمانهٔ همین خرید قابل اصلاح است؛ رمز و کد ورود را از مسیر امن پیگیری کنید')
  let different = false
  const result = original.map(answer => {
    if (!Object.hasOwn(changes, answer.key)) return answer
    const value = changes[answer.key]
    if (answer.value.trim() && !value) throw Error(`مقدار «${answer.label}» نمی‌تواند خالی شود`)
    if (value.length > (answer.kind === 'textarea' ? 2000 : 500)) throw Error('مقدار مشخصه بیش از حد مجاز است')
    if (value && answer.kind === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw Error('ایمیل معتبر نیست')
    if (value && answer.kind === 'url') { try { if (!['https:', 'http:'].includes(new URL(value).protocol)) throw Error() } catch { throw Error('نشانی سایت معتبر نیست') } }
    different ||= value !== answer.value
    return { ...answer, value }
  })
  if (!different) throw Error('مشخصات پیشنهادی با اطلاعات فعلی یکسان است')
  return result
}
