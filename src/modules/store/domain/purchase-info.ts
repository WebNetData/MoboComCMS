import { tehranDay } from '@/shared/time/day'

export const PURCHASE_FORMATS = ['AUTO', 'FILE', 'ACCOUNT', 'CODE', 'SERVICE', 'PHYSICAL', 'MIXED'] as const
export type PurchaseFormat = (typeof PURCHASE_FORMATS)[number]

export const ACCOUNT_OWNERSHIPS = ['DEDICATED', 'SHARED'] as const
export const ACCOUNT_PERMISSIONS = ['ALLOWED', 'RESTRICTED'] as const
export const MAX_ACTIVATION_GUIDES = 8
export const MAX_ACTIVATION_STEPS = 12

export type AccountOwnership = (typeof ACCOUNT_OWNERSHIPS)[number]
export type AccountPermission = (typeof ACCOUNT_PERMISSIONS)[number]
export type AccountTerms = {
  ownership?: AccountOwnership
  simultaneousUsers?: number
  devices?: number
  changeEmail?: AccountPermission
  changePassword?: AccountPermission
  transfer?: AccountPermission
}

export type ActivationGuide = { region: string; plan: string; steps: string[] }
export type PreorderTerms = { expectedOn: string; delayPolicy: string }

export function preorderIssue(terms: PreorderTerms | undefined, now = new Date()): string {
  return terms && terms.expectedOn < tehranDay(now) ? 'بازهٔ اعلام‌شدهٔ پیش‌سفارش گذشته است. منتظر اعلام شرایط جدید بمانید.' : ''
}

export type PurchaseInfo = {
  preorder?: PreorderTerms
  accountTerms?: AccountTerms
  activationGuides?: ActivationGuide[]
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

const ACCOUNT_TERM_KEYS = ['ownership', 'simultaneousUsers', 'devices', 'changeEmail', 'changePassword', 'transfer']

function requiredShape(input: unknown, keys: readonly string[], label: string): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !keys.includes(key))) {
    throw new Error(`ساختار ${label} معتبر نیست`)
  }
  return input as Record<string, unknown>
}

function choice<T extends string>(input: unknown, values: readonly T[], label: string): T | undefined {
  if (input === '' || input === undefined) return undefined
  if (typeof input !== 'string' || !values.includes(input as T)) throw new Error(`گزینهٔ ${label} معتبر نیست`)
  return input as T
}

function count(input: unknown, label: string): number | undefined {
  if (input === undefined || input === 0) return undefined
  if (typeof input !== 'number' || !Number.isSafeInteger(input) || input < 1 || input > 10000) {
    throw new Error(`تعداد ${label} باید بین ۱ تا ۱۰٬۰۰۰ باشد`)
  }
  return input
}

function validateAccountTerms(input: unknown): AccountTerms | undefined {
  if (input == null) return undefined
  const raw = requiredShape(input, ACCOUNT_TERM_KEYS, 'شرایط حساب')
  const terms: AccountTerms = {
    ownership: choice(raw.ownership, ACCOUNT_OWNERSHIPS, 'مالکیت'),
    simultaneousUsers: count(raw.simultaneousUsers, 'کاربران هم‌زمان'),
    devices: count(raw.devices, 'دستگاه‌ها'),
    changeEmail: choice(raw.changeEmail, ACCOUNT_PERMISSIONS, 'تغییر ایمیل'),
    changePassword: choice(raw.changePassword, ACCOUNT_PERMISSIONS, 'تغییر رمز'),
    transfer: choice(raw.transfer, ACCOUNT_PERMISSIONS, 'واگذاری حساب'),
  }
  return Object.values(terms).some(value => value !== undefined)
    ? Object.fromEntries(Object.entries(terms).filter(([, value]) => value !== undefined))
    : undefined
}

function validatePreorder(input: unknown): PreorderTerms | undefined {
  if (input == null) return undefined
  const raw = requiredShape(input, ['expectedOn', 'delayPolicy'], 'شرایط پیش‌سفارش')
  const date = raw.expectedOn
  if (typeof date !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(date)) throw new Error('تاریخ برآورد آماده‌سازی معتبر نیست')
  const parsed = new Date(`${date}T00:00:00Z`)
  if (!Number.isFinite(parsed.getTime()) || !parsed.toISOString().startsWith(date)) throw new Error('تاریخ برآورد آماده‌سازی معتبر نیست')
  if (typeof raw.delayPolicy !== 'string' || raw.delayPolicy.length > 800 || !cleanText(raw.delayPolicy, 800)) {
    throw new Error('شرایط تأخیر و انصراف را در حداکثر ۸۰۰ نویسه بنویسید')
  }
  return { expectedOn: date, delayPolicy: cleanText(raw.delayPolicy, 800) }
}

function guideText(input: unknown, limit: number): string {
  if (typeof input !== 'string' || input.length > limit) throw new Error('متن راهنمای فعال‌سازی معتبر نیست یا بیش از حد مجاز است')
  return cleanText(input, limit)
}

const scopeKey = (text: string) => text.normalize('NFKC').toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim()

function validateActivationGuides(input: unknown): ActivationGuide[] {
  if (input === undefined) return []
  if (!Array.isArray(input) || input.length > MAX_ACTIVATION_GUIDES) throw new Error('حداکثر ۸ راهنمای فعال‌سازی قابل درج است')
  const seen = new Set<string>()
  const guides: ActivationGuide[] = []
  for (const item of input) {
    const raw = requiredShape(item, ['region', 'plan', 'steps'], 'راهنمای فعال‌سازی')
    const region = guideText(raw.region ?? '', 80)
    const plan = guideText(raw.plan ?? '', 120)
    if (!Array.isArray(raw.steps) || raw.steps.length > MAX_ACTIVATION_STEPS) throw new Error('هر راهنما حداکثر ۱۲ مرحله دارد')
    const steps = raw.steps.map(step => guideText(step, 600)).filter(Boolean)
    if (!region && !plan && !steps.length) continue
    if (!steps.length) throw new Error('برای هر راهنمای فعال‌سازی دست‌کم یک مرحله وارد کنید')
    const key = JSON.stringify([scopeKey(region), scopeKey(plan)])
    if (seen.has(key)) throw new Error('برای این طرح و منطقه یک راهنما ثبت شده است')
    seen.add(key)
    guides.push({ region, plan, steps })
  }
  return guides
}

/** Regional scopes stay visible for the buyer to choose when a sold line has no region snapshot. */
export function activationGuidesForPurchase(guides: ActivationGuide[] = [], plan: string): ActivationGuide[] {
  return guides.filter(guide => !guide.plan || scopeKey(guide.plan) === scopeKey(plan))
}

/** Strictly validates data submitted by a product editor. Unknown fields are rejected to prevent silent loss. */
export function validatePurchaseInfo(input: unknown): PurchaseInfo {
  const raw = parse(input)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('اطلاعات دریافت محصول باید یک شیء باشد')
  const value = raw as Record<string, unknown>
  const allowed = new Set([...Object.keys(EMPTY_PURCHASE_INFO), 'accountTerms', 'activationGuides', 'preorder'])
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
  const accountTerms = validateAccountTerms(value.accountTerms)
  const activationGuides = validateActivationGuides(value.activationGuides)
  const preorder = validatePreorder(value.preorder)
  return {
    ...(preorder && { preorder }),
    ...(accountTerms && { accountTerms }),
    ...(activationGuides.length > 0 && { activationGuides }),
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
