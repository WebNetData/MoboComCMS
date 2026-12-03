import type { OrderField } from '@/modules/store/domain/order-inputs'

export const MAX_SERVICE_DESTINATIONS = 25
export const DESTINATION_FIELDS = ['email', 'account', 'region'] as const
export type DestinationField = (typeof DESTINATION_FIELDS)[number]
export type ServiceDestinationInput = { label: string; email: string; account: string; region: string }
export type ServiceDestination = ServiceDestinationInput & { id: number; version: number }

export function validateServiceDestination(input: unknown): ServiceDestinationInput {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('اطلاعات مقصد معتبر نیست')
  const raw = input as Record<string, unknown>, allowed = ['label', ...DESTINATION_FIELDS]
  if (Object.keys(raw).some(key => !allowed.includes(key as 'label' | DestinationField))) throw Error('فقط نام، ایمیل، شناسهٔ حساب و منطقه قابل ذخیره هستند؛ رمز عبور یا کد ورود را ذخیره نکنید')
  const text = (key: string, limit: number) => {
    const value = raw[key] ?? ''
    if (typeof value !== 'string' || value.length > limit || /[\u0000-\u001f]/u.test(value)) throw Error('متن مقصد معتبر نیست یا بیش از حد مجاز است')
    return value.trim()
  }
  const destination = { label: text('label', 80), email: text('email', 190), account: text('account', 120), region: text('region', 80) }
  if (!destination.label || !(destination.email || destination.account || destination.region)) throw Error('یک نام و دست‌کم یک مشخصهٔ غیرمحرمانه برای مقصد وارد کنید')
  if (destination.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(destination.email)) throw Error('ایمیل مقصد معتبر نیست')
  return destination
}

export function destinationMappingAllowed(kind: string, value: unknown): value is DestinationField {
  return value === 'email' ? kind === 'text' || kind === 'email' : value === 'account' ? kind === 'text' : value === 'region' ? kind === 'text' : false
}

/** Pass fieldsFor-filtered fields: options scope variants, never destination values. Secret fields stay untouched. */
export function destinationAnswers(destination: ServiceDestinationInput, fields: OrderField[], current: Record<string, string>) {
  const next = { ...current }
  for (const field of fields) {
    if (!destinationMappingAllowed(field.kind, field.profileField)) continue
    const value = destination[field.profileField]
    if (!value) continue
    next[field.key] = value
  }
  return next
}
