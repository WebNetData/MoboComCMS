export const PURCHASE_FORMATS = ['AUTO', 'FILE', 'ACCOUNT', 'CODE', 'SERVICE', 'PHYSICAL', 'MIXED'] as const
export type PurchaseFormat = (typeof PURCHASE_FORMATS)[number]

export type PurchaseInfo = {
  format: PurchaseFormat
  includes: string[]
  preparationHours: number
  requirements: string
  support: string
  instructions: string
  validityDays: number
}

export const EMPTY_PURCHASE_INFO: PurchaseInfo = {
  format: 'AUTO', includes: [], preparationHours: 0, requirements: '', support: '', instructions: '', validityDays: 0,
}

const cleanText = (value: unknown, limit: number) => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, limit)
const parse = (input: unknown): unknown => {
  if (typeof input !== 'string') return input
  try { return JSON.parse(input || '{}') } catch { throw new Error('اطلاعات دریافت محصول معتبر نیست') }
}

/** Strictly validates data submitted by a product editor. Unknown fields are rejected to prevent silent loss. */
export function validatePurchaseInfo(input: unknown): PurchaseInfo {
  const raw = parse(input)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('اطلاعات دریافت محصول باید یک شیء باشد')
  const value = raw as Record<string, unknown>
  const allowed = new Set(Object.keys(EMPTY_PURCHASE_INFO))
  if (Object.keys(value).some(key => !allowed.has(key))) throw new Error('فیلد ناشناخته در اطلاعات دریافت محصول')
  const format = (value.format ?? 'AUTO') as PurchaseFormat
  if (!PURCHASE_FORMATS.includes(format)) throw new Error('روش دریافت محصول معتبر نیست')
  const includesRaw = value.includes ?? []
  if (!Array.isArray(includesRaw) || includesRaw.length > 12) throw new Error('حداکثر ۱۲ مورد قابل درج است')
  const includes = includesRaw.map(item => {
    const text = cleanText(item, 160)
    if (typeof item !== 'string' || item.trim().length > 160) throw new Error('هر مورد باید متنی حداکثر ۱۶۰ نویسه باشد')
    return text
  }).filter(Boolean)
  const hours = value.preparationHours ?? 0
  const days = value.validityDays ?? 0
  if (typeof hours !== 'number' || !Number.isSafeInteger(hours) || hours < 0 || hours > 8760) throw new Error('زمان آماده‌سازی باید بین ۰ تا ۸۷۶۰ ساعت باشد')
  if (typeof days !== 'number' || !Number.isSafeInteger(days) || days < 0 || days > 3650) throw new Error('مدت اعتبار باید بین ۰ تا ۳۶۵۰ روز باشد')
  const text = (key: 'requirements' | 'support' | 'instructions', limit: number) => {
    const item = value[key] ?? ''
    if (typeof item !== 'string' || item.length > limit) throw new Error(`متن ${key} بیش از حد مجاز است`)
    return cleanText(item, limit)
  }
  return {
    format, includes, preparationHours: hours, requirements: text('requirements', 1200),
    support: text('support', 1200), instructions: text('instructions', 2000), validityDays: days,
  }
}

/** Safely reads legacy or damaged stored JSON without breaking the product page. */
export function readPurchaseInfo(stored: unknown): PurchaseInfo {
  try { return validatePurchaseInfo(stored) } catch { return { ...EMPTY_PURCHASE_INFO, includes: [] } }
}

export type PurchaseProductContext = {
  kind?: string
  digitalMode?: string
  isService?: boolean
  orderFields?: readonly { label?: string }[]
  deliveryTemplate?: { rows?: readonly { label?: string }[]; notices?: readonly { text?: string }[] }
}

/** Uses existing product configuration to describe AUTO output without inventing delivery promises. */
export function inferPurchaseIncludes(product: PurchaseProductContext, locale: 'fa' | 'en' = 'fa'): string[] {
  const labels = product.deliveryTemplate?.rows?.map(row => cleanText(row.label, 120)).filter(Boolean) ?? []
  const asks = product.orderFields?.map(field => cleanText(field.label, 120)).filter(Boolean) ?? []
  const output = new Set<string>()
  const fa = locale === 'fa'
  if (product.kind === 'PHYSICAL') output.add(fa ? 'کالای فیزیکی مطابق مشخصات محصول' : 'Physical item matching the product details')
  else if (product.isService) output.add(fa ? 'انجام خدمت ثبت‌شده برای این محصول' : 'The service described for this product')
  else if (product.digitalMode === 'FILES') output.add(fa ? 'فایل‌های دیجیتال قابل دریافت برای این محصول' : 'The digital files available for this product')
  else if (product.digitalMode === 'CODES') output.add(fa ? 'کد دیجیتال از موجودی محصول' : 'A digital code from this product’s stock')
  else if (product.digitalMode === 'MANUAL') output.add(fa ? 'تحویل دیجیتال توسط فروشگاه' : 'Digital delivery by the store')
  else output.add(fa ? 'محتوای ثبت‌شده برای این محصول' : 'The content configured for this product')
  labels.forEach(label => output.add(label))
  if (asks.length) output.add(fa ? `اطلاعات موردنیاز: ${asks.join('، ')}` : `Information needed: ${asks.join(', ')}`)
  return [...output].slice(0, 12)
}
