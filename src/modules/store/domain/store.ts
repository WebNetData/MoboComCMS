/**
 * Store rules shared by the storefront, the cart/checkout and the admin:
 * order fulfilment workflow, discount display, cart limits, shop listing
 * query parsing and the merchandising settings. Pure functions only.
 */

export class StoreError extends Error {
  constructor(message: string, public status = 400, public code = 'STORE_INVALID') { super(message) }
}

const toLatin = (value: string) => value.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))

// ------------------------------------------------------------------ fulfilment workflow

export const FULFILMENT_STATUSES = ['PENDING', 'PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED'] as const
export type FulfilmentStatus = (typeof FULFILMENT_STATUSES)[number]

export const FULFILMENT_LABEL: Record<FulfilmentStatus, string> = {
  PENDING: 'در انتظار تأیید',
  PROCESSING: 'در حال پردازش',
  PACKED: 'بسته‌بندی شد',
  SHIPPED: 'تحویل به مرسوله‌رسان',
  DELIVERED: 'تحویل داده شد',
  CANCELLED: 'لغو شد',
  RETURNED: 'مرجوع شد',
}

/** Which next states staff may move an order into. */
const NEXT: Record<FulfilmentStatus, FulfilmentStatus[]> = {
  PENDING: ['PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED'],
  PROCESSING: ['PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED'],
  PACKED: ['PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'],
  SHIPPED: ['DELIVERED', 'RETURNED'],
  DELIVERED: ['RETURNED'],
  CANCELLED: [],
  RETURNED: [],
}

export const isFulfilmentStatus = (value: unknown): value is FulfilmentStatus => (FULFILMENT_STATUSES as readonly string[]).includes(String(value))

export function canMoveTo(from: string, to: string): boolean {
  if (!isFulfilmentStatus(from) || !isFulfilmentStatus(to) || from === to) return false
  return NEXT[from].includes(to)
}

export const nextStatuses = (from: string): FulfilmentStatus[] => (isFulfilmentStatus(from) ? NEXT[from] : [])

/** The customer-facing tracking steps (Digikala style) and how far the order got. */
export const TRACKING_STEPS: { status: FulfilmentStatus; label: string }[] = [
  { status: 'PENDING', label: 'ثبت سفارش' },
  { status: 'PROCESSING', label: 'پردازش انبار' },
  { status: 'PACKED', label: 'آمادهٔ ارسال' },
  { status: 'SHIPPED', label: 'تحویل به مرسوله‌رسان' },
  { status: 'DELIVERED', label: 'تحویل به مشتری' },
]

export function trackingIndex(status: string): number {
  const index = TRACKING_STEPS.findIndex((step) => step.status === status)
  return index < 0 ? 0 : index
}

// ------------------------------------------------------------------ prices

/** A list price is shown only while it is higher than the price and its timed offer has not ended. */
export function listPriceActive(priceMinor: bigint, compareAtMinor: bigint, saleEndsAt: Date | null | undefined, now = new Date()): boolean {
  return compareAtMinor > priceMinor && priceMinor > 0n && (!saleEndsAt || saleEndsAt > now)
}

/** Whole-number discount percentage (floored so we never overstate it). */
export function discountPercent(priceMinor: bigint, compareAtMinor: bigint): number {
  if (compareAtMinor <= priceMinor || compareAtMinor <= 0n) return 0
  return Number(((compareAtMinor - priceMinor) * 100n) / compareAtMinor)
}

// ------------------------------------------------------------------ cart

export const MAX_CART_LINES = 50
export const MAX_LINE_QUANTITY = 30

/** Highest quantity one cart line may hold, from stock (-1 = unlimited) and the per-order limit (0 = none). */
/** Same sellable stock in Admin and storefront; -1 means unlimited only when neither scope caps it. */
export function sellableStock(stock: number, variantStock: number | null): number {
  const variants = variantStock ?? -1
  return stock >= 0 ? (variants >= 0 ? Math.min(stock, variants) : stock) : variants
}

export function lineLimit(stock: number, variantStock: number | null, maxPerOrder: number): number {
  let limit = MAX_LINE_QUANTITY
  if (stock >= 0) limit = Math.min(limit, stock)
  if (variantStock !== null && variantStock >= 0) limit = Math.min(limit, variantStock)
  if (maxPerOrder > 0) limit = Math.min(limit, maxPerOrder)
  return Math.max(0, limit)
}

type SelectableVariant = { attributes: Record<string, string>; limit: number }

/** Selects the clicked option without changing other attributes when that combination exists. */
export function variantOption<T extends SelectableVariant>(variants: readonly T[], current: T | null, key: string, value: string) {
  const matching = variants.filter((row) => row.attributes[key] === value)
  const contextual = matching.filter((row) => Object.entries(current?.attributes || {}).every(([name, selected]) => name === key || row.attributes[name] === selected))
  const candidates = contextual.length ? contextual : matching
  const selected = candidates.find((row) => row.limit > 0) || candidates[0] || null
  return {
    selected,
    inStock: candidates.some((row) => row.limit > 0),
    changesOtherOptions: contextual.length === 0 && matching.some((row) => row.limit > 0),
  }
}

export function normalizeQuantity(value: unknown): number {
  const quantity = Math.floor(Number(toLatin(String(value ?? '')).trim() || NaN))
  if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > MAX_LINE_QUANTITY) throw new StoreError('تعداد معتبر نیست', 400, 'BAD_QUANTITY')
  return quantity
}

// ------------------------------------------------------------------ shop listing

export const SHOP_SORTS = [
  { key: 'newest', label: 'جدیدترین' },
  { key: 'bestselling', label: 'پرفروش‌ترین' },
  { key: 'views', label: 'پربازدیدترین' },
  { key: 'cheap', label: 'ارزان‌ترین' },
  { key: 'expensive', label: 'گران‌ترین' },
  { key: 'discount', label: 'بیشترین تخفیف' },
] as const
export type ShopSort = (typeof SHOP_SORTS)[number]['key']

export type ShopQuery = {
  q: string
  model?: string
  category: string
  brands: string[]
  /** Price bounds in the shop's display unit (e.g. toman); 0 = open. */
  min: number
  max: number
  available: boolean
  discounted: boolean
  kind: '' | 'PHYSICAL' | 'VIRTUAL'
  /** Members' rating at least this (3 or 4); 0 = any. */
  rating: number
  /** Digital products handed over by themselves on payment. */
  instant: boolean
  /** Downloadable file products within the existing virtual Store catalogue. */
  files?: boolean
  /** Technical specifications picked in the filters: key → accepted values (any of them). */
  specs: Record<string, string[]>
  sort: ShopSort
  page: number
}

/** A specification filter travels as s_<key>=value (repeated for several values). */
export const SPEC_PARAM = 's_'
const specKey = (value: string) => /^[a-z][a-z0-9_]{0,39}$/.test(value) ? value : ''

type Params = Record<string, string | string[] | undefined>
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || ''
const slugLike = (value: string) => value.trim().toLowerCase().replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 80)
const amount = (value: string) => {
  const number = Number(toLatin(value).replace(/[,،٬\s]/g, ''))
  return Number.isFinite(number) && number > 0 ? Math.min(number, 1e13) : 0
}

export function parseShopQuery(params: Params): ShopQuery {
  const sort = first(params.sort)
  const brands = (Array.isArray(params.brand) ? params.brand : first(params.brand).split(','))
    .map(slugLike).filter(Boolean)
  const kind = first(params.kind).toUpperCase()
  let min = amount(first(params.min))
  let max = amount(first(params.max))
  if (min && max && min > max) [min, max] = [max, min]
  return {
    q: first(params.q).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80),
    model: first(params.model).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 120) || undefined,
    category: slugLike(first(params.category)),
    brands: [...new Set(brands)].slice(0, 20),
    min,
    max,
    available: first(params.available) === '1',
    discounted: first(params.discounted) === '1',
    kind: kind === 'PHYSICAL' || kind === 'VIRTUAL' ? kind : '',
    rating: ['3', '4'].includes(first(params.rating)) ? Number(first(params.rating)) : 0,
    instant: first(params.instant) === '1',
    files: first(params.files) === '1' && kind !== 'PHYSICAL',
    specs: Object.fromEntries(Object.entries(params).flatMap(([name, value]) => {
      const key = name.startsWith(SPEC_PARAM) ? specKey(name.slice(SPEC_PARAM.length)) : ''
      const values = (Array.isArray(value) ? value : [value || '']).map((item) => item.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 80)).filter(Boolean)
      return key && values.length ? [[key, [...new Set(values)].slice(0, 20)]] : []
    }).slice(0, 12)),
    sort: SHOP_SORTS.some((option) => option.key === sort) ? (sort as ShopSort) : 'newest',
    page: Math.max(1, Math.min(2_147_483_647, Math.floor(Number(toLatin(first(params.page)))) || 1)),
  }
}

/** Query string for a listing URL; `patch` overrides fields (page resets unless given). */
export function shopQueryString(query: ShopQuery, patch: Partial<ShopQuery> = {}): string {
  const next = { ...query, page: 1, ...patch }
  const params = new URLSearchParams()
  if (next.q) params.set('q', next.q)
  if (next.model) params.set('model', next.model)
  if (next.category) params.set('category', next.category)
  if (next.brands.length) params.set('brand', next.brands.join(','))
  if (next.min) params.set('min', String(next.min))
  if (next.max) params.set('max', String(next.max))
  if (next.available) params.set('available', '1')
  if (next.discounted) params.set('discounted', '1')
  if (next.kind) params.set('kind', next.kind)
  if (next.rating) params.set('rating', String(next.rating))
  if (next.instant) params.set('instant', '1')
  if (next.files) params.set('files', '1')
  for (const [key, values] of Object.entries(next.specs)) for (const value of values) params.append(`${SPEC_PARAM}${key}`, value)
  if (next.sort !== 'newest') params.set('sort', next.sort)
  if (next.page > 1) params.set('page', String(next.page))
  const text = params.toString()
  return text ? `?${text}` : ''
}

/** True when anything narrows the listing (the shop landing shows only without filters). */
export const isFiltered = (query: ShopQuery) =>
  Boolean(query.q || query.model || query.category || query.brands.length || query.min || query.max || query.available || query.discounted || query.kind || query.rating || query.instant || query.files || Object.keys(query.specs).length || query.sort !== 'newest' || query.page > 1)

/** Only the store half is chosen (?kind=…): that half's own front page, not a listing. */
/** The file store's own front: «files» alone (with or without the digital half). */
export const isFileStoreFront = (query: ShopQuery) => !!query.files && !isFiltered({ ...query, files: false, kind: '' })
export const isStoreFront = (query: ShopQuery) => !!query.kind && !isFiltered({ ...query, kind: '' })

// ------------------------------------------------------------------ merchandising settings

export type StoreSlide = { image: string; title: string; subtitle: string; href: string; cta: string }
export type StoreTile = { image: string; title: string; href: string }
export const STORE_PROMISE_ICONS = ['truck', 'card', 'return', 'shield', 'headset', 'bolt', 'check'] as const
export type StorePromise = { icon: typeof STORE_PROMISE_ICONS[number]; title: string; text: string }
export const DEFAULT_STORE_PROMISES: StorePromise[] = [
  { icon: 'truck', title: 'روش ارسال', text: 'روش و هزینهٔ ارسال در تکمیل سفارش مشخص می‌شود' },
  { icon: 'card', title: 'روش پرداخت', text: 'روش پرداخت را در تکمیل سفارش انتخاب کنید' },
  { icon: 'return', title: 'شرایط مرجوعی', text: 'پیش از خرید، شرایط مرجوعی را بررسی کنید' },
  { icon: 'shield', title: 'شرایط ضمانت', text: 'شرایط ضمانت هر کالا را در صفحهٔ آن بخوانید' },
  { icon: 'headset', title: 'پشتیبانی', text: 'پیگیری از مرکز پشتیبانی حساب کاربری' },
]
export const DEFAULT_ORDER_PAUSE_NOTICE = 'پذیرش سفارش جدید موقتاً متوقف است. سفارش‌های قبلی از حساب کاربری قابل پیگیری‌اند.'
export type StoreSettings = {
  /** Shop landing hero carousel. */
  slides: StoreSlide[]
  /** Two/four promotional banners under the offers rail. */
  banners: StoreTile[]
  offerTitle: string
  /** Stock at or below this counts as "low" (per-product threshold overrides it). */
  lowStockDefault: number
  showBrands: boolean
  showCategories: boolean
  showFileStore: boolean
  fileStoreName: string
  fileStoreTitle: string
  fileStoreDescription: string
  showPriceHistory: boolean
  priceHistoryDays: number
  priceDropNotifications: boolean
  showFrequentlyBoughtTogether: boolean
  frequentlyBoughtDays: number
  frequentlyBoughtMinimumBuyers: number
  showProductRelationships: boolean
  showProductBundles: boolean
  giftOrdersEnabled: boolean
  giftWrapEnabled: boolean
  /** Trust badges under the product buy box. */
  badges: string[]
  servicePromises: StorePromise[]
  ordersPaused: boolean
  orderPauseNotice: string
  /** Warn cashier at or above this order discount percentage; 0 disables that warning. */
  counterDiscountWarningPercent: number
  /** Owner-selected CMS Pages shown beside purchasing information; public pages only. */
  purchaseGuidePageIds: number[]
  /** Free-text note under the cart total (return policy, shipping note…). */
  cartNote: string
  /**
   * Hours within which a specialist delivers a virtual order by hand (0 = say nothing): told to the buyer while it is
   * made, and past it the order is flagged to the team (store/server/staff-delivery).
   */
  staffDeliveryHours: number
  expertReminderMinutes: number
  ordinarySmsWindowSeconds: number
  independentAccountsEnabled: boolean
  /** The line above what a specialist delivered, on the buyer's order page. Empty = no line. */
  deliveredNote: string
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  slides: [],
  banners: [],
  offerTitle: 'پیشنهاد شگفت‌انگیز',
  lowStockDefault: 3,
  showBrands: true,
  showCategories: true,
  showFileStore: true,
  fileStoreName: 'فروشگاه فایل',
  fileStoreTitle: 'فایل‌های کاربردی، آمادهٔ دریافت',
  fileStoreDescription: 'نرم‌افزار، فایل و منابع دیجیتال را انتخاب کنید؛ پس از خرید یا با دسترسی ویژه، از حساب خود دریافت کنید.',
  showPriceHistory: false,
  priceHistoryDays: 365,
  priceDropNotifications: true,
  showFrequentlyBoughtTogether: false,
  frequentlyBoughtDays: 90,
  frequentlyBoughtMinimumBuyers: 3,
  showProductRelationships: false,
  showProductBundles: false,
  giftOrdersEnabled: false,
  giftWrapEnabled: false,
  badges: [],
  servicePromises: DEFAULT_STORE_PROMISES,
  ordersPaused: false,
  orderPauseNotice: '',
  counterDiscountWarningPercent: 20,
  purchaseGuidePageIds: [],
  cartNote: '',
  staffDeliveryHours: 24,
  expertReminderMinutes: 10,
  ordinarySmsWindowSeconds: 60,
  independentAccountsEnabled: false,
  deliveredNote: 'این اطلاعات فقط به شما نشان داده می‌شود. اگر اکانت است، پس از ورود رمز را عوض کنید و آن را با کسی در میان نگذارید.'
}

const cleanText = (value: unknown, max: number) => String(value ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)

/** Same-site path or https URL; anything else is dropped. */
export function safeLink(value: unknown): string {
  const text = String(value ?? '').trim()
  if (/^\/(?!\/)[^\s<>"'`]*$/.test(text)) return text.slice(0, 300)
  try {
    const url = new URL(text)
    return url.protocol === 'https:' ? url.toString().slice(0, 300) : ''
  } catch { return '' }
}

/** Uploaded media path or https image; anything else is dropped. */
export function safeImage(value: unknown): string {
  const text = String(value ?? '').trim()
  if (/^\/(?!\/)[^\s<>"'`\\]{1,299}$/.test(text)) return text
  try {
    const url = new URL(text)
    return url.protocol === 'https:' ? url.toString().slice(0, 500) : ''
  } catch { return '' }
}

export function normalizeStoreSettings(input: unknown, base: StoreSettings = DEFAULT_STORE_SETTINGS): StoreSettings {
  const raw = input && typeof input === 'object' && !Array.isArray(input) ? input as Record<string, unknown> : {}
  const list = (value: unknown) => (Array.isArray(value) ? value : [])
  const slides = raw.slides === undefined ? base.slides : list(raw.slides).slice(0, 8).map((row) => {
    const item = (row || {}) as Record<string, unknown>
    return { image: safeImage(item.image), title: cleanText(item.title, 90), subtitle: cleanText(item.subtitle, 160), href: safeLink(item.href), cta: cleanText(item.cta, 30) }
  }).filter((slide) => slide.image || slide.title)
  const banners = raw.banners === undefined ? base.banners : list(raw.banners).slice(0, 4).map((row) => {
    const item = (row || {}) as Record<string, unknown>
    return { image: safeImage(item.image), title: cleanText(item.title, 60), href: safeLink(item.href) }
  }).filter((banner) => banner.image)
  const badges = raw.badges === undefined ? base.badges : list(raw.badges).map((badge) => cleanText(badge, 40)).filter(Boolean).slice(0, 6)
  const promises = raw.servicePromises === undefined
    ? raw.badges === undefined ? base.servicePromises ?? DEFAULT_STORE_PROMISES : badges.map(title => ({ icon: 'check' as const, title, text: '' }))
    : list(raw.servicePromises).slice(0, 6).map(value => {
      const item = value && typeof value === 'object' ? value as Record<string, unknown> : {}
      return { icon: STORE_PROMISE_ICONS.includes(item.icon as StorePromise['icon']) ? item.icon as StorePromise['icon'] : 'check' as const, title: cleanText(item.title, 60), text: cleanText(item.text, 160) }
    }).filter(item => item.title)
  const low = raw.lowStockDefault === undefined ? base.lowStockDefault : Math.floor(Number(raw.lowStockDefault))
  const historyDays = raw.priceHistoryDays === undefined ? base.priceHistoryDays : Number(raw.priceHistoryDays)
  const purchaseDays = raw.frequentlyBoughtDays === undefined ? base.frequentlyBoughtDays : Number(raw.frequentlyBoughtDays)
  const purchaseBuyers = raw.frequentlyBoughtMinimumBuyers === undefined ? base.frequentlyBoughtMinimumBuyers : Number(raw.frequentlyBoughtMinimumBuyers)
  return {
    slides,
    banners,
    offerTitle: raw.offerTitle === undefined ? base.offerTitle : cleanText(raw.offerTitle, 40) || DEFAULT_STORE_SETTINGS.offerTitle,
    lowStockDefault: Number.isSafeInteger(low) && low >= 0 && low <= 10_000 ? low : base.lowStockDefault,
    showBrands: raw.showBrands === undefined ? base.showBrands : raw.showBrands === true,
    showCategories: raw.showCategories === undefined ? base.showCategories : raw.showCategories === true,
    showFileStore: raw.showFileStore === undefined ? base.showFileStore : raw.showFileStore === true,
    fileStoreName: raw.fileStoreName === undefined ? base.fileStoreName ?? DEFAULT_STORE_SETTINGS.fileStoreName : cleanText(raw.fileStoreName, 40) || DEFAULT_STORE_SETTINGS.fileStoreName,
    fileStoreTitle: raw.fileStoreTitle === undefined ? base.fileStoreTitle : cleanText(raw.fileStoreTitle, 80) || DEFAULT_STORE_SETTINGS.fileStoreTitle,
    fileStoreDescription: raw.fileStoreDescription === undefined ? base.fileStoreDescription : cleanText(raw.fileStoreDescription, 240),
    showPriceHistory: raw.showPriceHistory === undefined ? base.showPriceHistory : raw.showPriceHistory === true,
    priceHistoryDays: Number.isSafeInteger(historyDays) && historyDays >= 30 && historyDays <= 730 ? historyDays : base.priceHistoryDays,
    priceDropNotifications: raw.priceDropNotifications === undefined ? base.priceDropNotifications : raw.priceDropNotifications === true,
    showFrequentlyBoughtTogether: raw.showFrequentlyBoughtTogether === undefined ? base.showFrequentlyBoughtTogether : raw.showFrequentlyBoughtTogether === true,
    frequentlyBoughtDays: Number.isSafeInteger(purchaseDays) && purchaseDays >= 30 && purchaseDays <= 365 ? purchaseDays : base.frequentlyBoughtDays,
    frequentlyBoughtMinimumBuyers: Number.isSafeInteger(purchaseBuyers) && purchaseBuyers >= 3 && purchaseBuyers <= 100 ? purchaseBuyers : base.frequentlyBoughtMinimumBuyers,
    showProductRelationships: raw.showProductRelationships === undefined ? base.showProductRelationships : raw.showProductRelationships === true,
    showProductBundles: raw.showProductBundles === undefined ? base.showProductBundles : raw.showProductBundles === true,
    giftOrdersEnabled: raw.giftOrdersEnabled === undefined ? base.giftOrdersEnabled : raw.giftOrdersEnabled === true,
    giftWrapEnabled: raw.giftWrapEnabled === undefined ? base.giftWrapEnabled : raw.giftWrapEnabled === true,
    badges,
    servicePromises: promises,
    ordersPaused: raw.ordersPaused === undefined ? base.ordersPaused ?? false : raw.ordersPaused === true,
    orderPauseNotice: raw.orderPauseNotice === undefined ? base.orderPauseNotice ?? '' : cleanText(raw.orderPauseNotice, 300),
    counterDiscountWarningPercent: (() => { const value = raw.counterDiscountWarningPercent === undefined ? base.counterDiscountWarningPercent ?? 20 : Number(raw.counterDiscountWarningPercent); return Number.isFinite(value) && value >= 0 && value <= 100 ? Math.round(value) : base.counterDiscountWarningPercent ?? 20 })(),
    purchaseGuidePageIds: raw.purchaseGuidePageIds === undefined ? base.purchaseGuidePageIds ?? [] : [...new Set(list(raw.purchaseGuidePageIds).filter((id): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 0))].slice(0, 6),
    cartNote: raw.cartNote === undefined ? base.cartNote : cleanText(raw.cartNote, 300),
    deliveredNote: raw.deliveredNote === undefined ? base.deliveredNote ?? DEFAULT_STORE_SETTINGS.deliveredNote : cleanText(raw.deliveredNote, 300),
    independentAccountsEnabled: raw.independentAccountsEnabled === undefined ? base.independentAccountsEnabled ?? false : raw.independentAccountsEnabled === true,
    ordinarySmsWindowSeconds: (() => { const seconds = raw.ordinarySmsWindowSeconds === undefined ? base.ordinarySmsWindowSeconds ?? 60 : Number(raw.ordinarySmsWindowSeconds); return Number.isSafeInteger(seconds) && (seconds === 0 || seconds >= 15 && seconds <= 120) ? seconds : base.ordinarySmsWindowSeconds ?? 60 })(),
    expertReminderMinutes: (() => { const minutes = raw.expertReminderMinutes === undefined ? base.expertReminderMinutes ?? DEFAULT_STORE_SETTINGS.expertReminderMinutes : Math.floor(Number(raw.expertReminderMinutes)); return Number.isSafeInteger(minutes) && minutes >= 0 && minutes <= 1440 ? minutes : base.expertReminderMinutes ?? DEFAULT_STORE_SETTINGS.expertReminderMinutes })(),
    staffDeliveryHours: (() => { const hours = raw.staffDeliveryHours === undefined ? base.staffDeliveryHours ?? DEFAULT_STORE_SETTINGS.staffDeliveryHours : Math.floor(Number(raw.staffDeliveryHours)); return Number.isSafeInteger(hours) && hours >= 0 && hours <= 720 ? hours : base.staffDeliveryHours ?? DEFAULT_STORE_SETTINGS.staffDeliveryHours })(),
  }
}

// ------------------------------------------------------------------ brands

export function validateBrand(input: Record<string, unknown>) {
  const name = cleanText(input.name, 80)
  const slug = String(input.slug ?? '').trim().toLowerCase()
  if (name.length < 2) throw new StoreError('نام برند را وارد کنید')
  if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(slug)) throw new StoreError('نامک برند فقط حروف لاتین کوچک، عدد و خط تیره باشد')
  const sortOrder = Math.floor(Number(input.sortOrder) || 0)
  return {
    name, slug,
    nameEn: cleanText(input.nameEn, 80),
    logo: safeImage(input.logo),
    description: cleanText(input.description, 600),
    featured: input.featured === true,
    sortOrder: Number.isSafeInteger(sortOrder) ? sortOrder : 0,
  }
}
