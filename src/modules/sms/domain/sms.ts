// SMS (IPPanel): phone numbers, settings, event templates and OTP rules (pure).

import { OTP_GROUPS, type OtpTemplates } from './templates'
import { latinDigits } from '@/shared/text/digits'

/** Iranian mobile in E.164 (+989xxxxxxxxx), or '' when invalid. Accepts 09…, 9…, 989…, +989…, 00989…, Persian digits. */
export function normalizeMobile(value: unknown): string {
  const digits = latinDigits(value).replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/^00/, '')
  const local = digits.startsWith('98') ? digits.slice(2) : digits.startsWith('0') ? digits.slice(1) : digits
  return /^9\d{9}$/.test(local) ? `+98${local}` : ''
}

/** 0912 345 6789 for display. */
export function displayMobile(e164: string): string {
  const mobile = normalizeMobile(e164)
  return mobile ? `0${mobile.slice(3, 6)} ${mobile.slice(6, 9)} ${mobile.slice(9)}` : e164
}

/** 0912***6789 for logs and notices. */
export const maskMobile = (e164: string) => {
  const mobile = normalizeMobile(e164)
  return mobile ? `0${mobile.slice(3, 6)}***${mobile.slice(-4)}` : ''
}

export type SmsAudience = 'user' | 'admin'

export interface SmsEventDef {
  id: string
  audience: SmsAudience
  label: string
  /** Variables available in the text template and as pattern params. */
  vars: string[]
  template: string
}

// User events mirror the customer inbox (notifications); admin events alert staff.
export const SMS_EVENTS: SmsEventDef[] = [
  { id: 'STORE_ACTION_REQUIRED', audience: 'user', label: 'سفارش منتظر پاسخ مشتری', vars: ['name', 'title', 'body', 'link'], template: '{name} عزیز، {title}\n{body}\n{link}\n{brand}' },
  { id: 'STORE_CUSTOMER_REPLY', audience: 'user', label: 'پاسخ مشتری به کارشناس سفارش', vars: ['name', 'title', 'body', 'link'], template: '{title}\n{body}\n{link}\n{brand}' },
  { id: 'SHIPMENT_TRACKING', audience: 'user', label: 'ثبت رهگیری بسته سفارش', vars: ['name', 'title', 'body', 'link'], template: '{name} عزیز، {title}\n{body}\n{link}\n{brand}' },
  { id: 'STORE_EXPERT_FOLLOWUP', audience: 'user', label: 'موعد پیگیری کارشناس سفارش', vars: ['name', 'title', 'body', 'link'], template: '{title}\n{body}\n{link}\n{brand}' },
  { id: 'STORE_SERVICE_UPDATE', audience: 'user', label: 'پرداخت هزینه تکمیلی سفارش', vars: ['name', 'title', 'body', 'link'], template: '{title}\n{body}\n{link}\n{brand}' },
  { id: 'ORDER_STATUS', audience: 'user', label: 'تغییر وضعیت سفارش و محصول', vars: ['name', 'title', 'body', 'link'], template: '{name} عزیز، {title}\n{body}\n{link}\n{brand}' },
  { id: 'STORE_RECEIPT', audience: 'user', label: 'فاکتور فروش حضوری', vars: ['name','title','body','link'], template: '{name} عزیز، {title}\n{link}\n{brand}' },
  { id: 'STORE_PICKUP_READY', audience: 'user', label: 'سفارش آمادهٔ تحویل از فروشگاه', vars: ['name','title','body','link'], template: '{name} عزیز، {body}\n{link}\n{brand}' },
  { id: 'FORM_STAGE', audience: 'user', label: 'مرحلهٔ کار درخواست (مشتری، مثل تعمیر)', vars: ['name', 'form', 'stage', 'message', 'link'], template: '{name} عزیز، {form}: {stage}\n{message}\n{brand}' },
  { id: 'CRM_BIRTHDAY', audience: 'user', label: 'تبریک تولد', vars: ['name', 'title', 'body', 'link'], template: '{name} عزیز، {body}\n{link}\n{brand}' },
  { id: 'CRM_OFFER', audience: 'user', label: 'پیشنهاد و تخفیف موردعلاقه', vars: ['name', 'title', 'body', 'link'], template: '{name} عزیز، {body}\n{link}\n{brand}' },
  { id: 'CRM_WINBACK', audience: 'user', label: 'پیشنهاد بازگشت مشتری', vars: ['name', 'title', 'body', 'link'], template: '{name} عزیز، {body}\n{link}\n{brand}' },
  { id: 'PRODUCT_PRICE_DROP', audience: 'user', label: 'کاهش قیمت کالای دنبال‌شده', vars: ['name', 'title', 'body', 'link'], template: '{name} عزیز، {body}\n{link}\n{brand}' },
  { id: 'PAYMENT_PAID', audience: 'user', label: 'پرداخت تأیید شد', vars: ['name', 'title', 'link'], template: '{name} عزیز، {title}.\n{link}\n{brand}' },
  { id: 'RECEIPT_REJECTED', audience: 'user', label: 'رسید کارت به کارت رد شد', vars: ['name', 'title', 'body', 'link'], template: '{name} عزیز، {body}\nبرای ارسال دوباره: {link}\n{brand}' },
  { id: 'PAYMENT_CLOSED', audience: 'user', label: 'فاکتور بسته شد', vars: ['name', 'title', 'link'], template: '{name} عزیز، {title}.\n{link}\n{brand}' },
  { id: 'PRODUCT_DELIVERED', audience: 'user', label: 'محصول تحویل/ارسال شد', vars: ['name', 'title', 'body', 'link'], template: '{name} عزیز، {body}\n{link}\n{brand}' },
  { id: 'DELIVERY_DELAYED', audience: 'user', label: 'تأخیر در تحویل', vars: ['name', 'title', 'body', 'link'], template: '{name} عزیز، {body}\n{brand}' },
  { id: 'MEMBERSHIP', audience: 'user', label: 'اشتراک ویژه (VIP)', vars: ['name', 'title', 'body', 'link'], template: '{name} عزیز، {body}\n{brand}' },
  { id: 'TICKET_REPLY', audience: 'user', label: 'پاسخ تیکت پشتیبانی', vars: ['name', 'title', 'link'], template: '{name} عزیز، به تیکت شما پاسخ داده شد.\n{link}\n{brand}' },
  { id: 'SUBSCRIPTION_EXPIRING', audience: 'user', label: 'نزدیک شدن پایان اشتراک', vars: ['name', 'title', 'body', 'link'], template: '{name} عزیز، {body}\n{link}\n{brand}' },
  { id: 'SUBSCRIPTION_EXPIRED', audience: 'user', label: 'پایان اشتراک', vars: ['name', 'title', 'body', 'link'], template: '{name} عزیز، {body}\n{link}\n{brand}' },
  { id: 'SUBSCRIPTION_READY', audience: 'user', label: 'فعال شدن سرویس', vars: ['name', 'title', 'link'], template: '{name} عزیز، {title}.\n{link}\n{brand}' },
  { id: 'SUBSCRIPTION_RENEWED', audience: 'user', label: 'تمدید سرویس', vars: ['name', 'title', 'link'], template: '{name} عزیز، {title}.\n{link}\n{brand}' },
  { id: 'ORDER_REFUND', audience: 'user', label: 'لغو/مرجوعی و برگشت وجه', vars: ['name', 'title', 'body', 'link'], template: '{name} عزیز، {body}\n{link}\n{brand}' },
  { id: 'STOCK_BACK', audience: 'user', label: 'موجود شدن کالای موردنظر', vars: ['name', 'title', 'link'], template: '{name} عزیز، {title}\n{link}\n{brand}' },
  { id: 'CART_REMINDER', audience: 'user', label: 'یادآوری سبد خرید رهاشده', vars: ['name', 'body', 'link'], template: '{name} عزیز، {body}\n{link}\n{brand}' },
  { id: 'GIFT_CARD', audience: 'user', label: 'کارت هدیه', vars: ['name', 'title', 'link'], template: '{name} عزیز، {title}\n{link}\n{brand}' },
  { id: 'LOYALTY', audience: 'user', label: 'باشگاه مشتریان (امتیاز و سطح)', vars: ['name', 'title', 'link'], template: '{name} عزیز، {title}\n{link}\n{brand}' },
  { id: 'CONTENT_PURCHASE', audience: 'user', label: 'خرید فایل یا مقالهٔ پولی', vars: ['name', 'title', 'link'], template: '{name} عزیز، {title}\n{link}\n{brand}' },
  { id: 'MARKETPLACE', audience: 'user', label: 'فروشندگان (سفارش تازه، تسویه، وضعیت فروشگاه)', vars: ['name', 'title', 'body', 'link'], template: '{name} عزیز، {body}\n{link}\n{brand}' },
  { id: 'LIVECHAT', audience: 'user', label: 'گفت‌وگوی آنلاین (پاسخ اپراتور)', vars: ['name', 'title', 'link'], template: '{name} عزیز، {title}\n{link}\n{brand}' },
  { id: 'FX_RATE', audience: 'user', label: 'نرخ ارز منتظر تأیید (مدیر)', vars: ['name', 'title', 'link'], template: '{title}\n{link}\n{brand}' },
  { id: 'ADS', audience: 'user', label: 'تبلیغات (تأیید و وضعیت کمپین)', vars: ['name', 'title', 'link'], template: '{name} عزیز، {title}\n{link}\n{brand}' },
  { id: 'ADMIN_RECEIPT', audience: 'admin', label: 'رسید کارت به کارت جدید (مدیر)', vars: ['invoice', 'amount'], template: 'رسید پرداخت جدید برای فاکتور {invoice} به مبلغ {amount} ثبت شد و منتظر تأیید است.' },
  { id: 'ADMIN_ORDER', audience: 'admin', label: 'سفارش پرداخت‌شدهٔ جدید (مدیر)', vars: ['invoice', 'amount'], template: 'سفارش جدید پرداخت شد: فاکتور {invoice} — {amount}' },
  { id: 'ADMIN_TICKET', audience: 'admin', label: 'تیکت جدید (مدیر)', vars: ['subject', 'name'], template: 'تیکت جدید از {name}: {subject}' },
  { id: 'ADMIN_ORDER_LATE', audience: 'admin', label: 'سفارش دیرکرد (مدیر)', vars: ['order', 'hours'], template: 'سفارش {order} بیش از {hours} ساعت پس از پرداخت هنوز تحویل نشده است.' },
  { id: 'ADMIN_RETURN', audience: 'admin', label: 'درخواست لغو یا مرجوعی (مدیر)', vars: ['order', 'kind', 'name'], template: '{kind} جدید برای سفارش {order} از {name}؛ منتظر بررسی است.' },
]

export const smsEvent = (id: string) => SMS_EVENTS.find((event) => event.id === id)

export const SMS_GROUPS = [
  { id: 'store', label: 'فروشگاه و محصول' },
  { id: 'services', label: 'خدمات و درخواست‌ها' },
  { id: 'billing', label: 'پرداخت و اشتراک' },
  { id: 'support', label: 'پشتیبانی' },
  { id: 'engagement', label: 'ارتباط با مشتری' },
  { id: 'system', label: 'مدیریت و سایر بخش‌ها' },
] as const

export function smsEventGroup(id: string): typeof SMS_GROUPS[number]['id'] {
  if (id.startsWith('FORM_')) return 'services'
  if (/^(STORE_|PRODUCT_|ORDER_|STOCK_|CART_|GIFT_|LOYALTY|ADMIN_ORDER|ADMIN_RETURN)/.test(id)) return 'store'
  if (/^(PAYMENT_|RECEIPT_|SUBSCRIPTION_|MEMBERSHIP|CONTENT_PURCHASE|ADMIN_RECEIPT)/.test(id)) return 'billing'
  if (/^(TICKET_|ADMIN_TICKET|LIVECHAT)/.test(id)) return 'support'
  if (id.startsWith('CRM_')) return 'engagement'
  return 'system'
}

export interface SmsEventSetting {
  enabled: boolean; text: string; pattern: string
  /** Approved provider placeholder -> event variable. Absent keeps legacy wiring. */
  params?: Record<string, string>
}

export interface SmsConfig {
  enabled: boolean
  /** Encrypted at rest; never returned to the browser. */
  apiKey: string
  /** Sender line in E.164, e.g. +983000505. */
  fromNumber: string
  otpLogin: boolean
  /** Approved IPPanel pattern for OTP (fast, skips review); its variable name. */
  otpPattern: string
  otpParam: string
  otpText: string
  otpTemplates: OtpTemplates
  /** Staff mobiles for admin alerts. */
  adminPhones: string[]
  events: Record<string, SmsEventSetting>
}

export const DEFAULT_SMS: SmsConfig = {
  enabled: false,
  apiKey: '',
  fromNumber: '',
  otpLogin: true,
  otpPattern: '',
  otpParam: 'code',
  otpText: 'کد ورود شما به {brand}: {code}\nاین کد را در اختیار دیگران قرار ندهید.',
  otpTemplates: {},
  adminPhones: [],
  events: Object.fromEntries(SMS_EVENTS.map((event) => [event.id, { enabled: ['SHIPMENT_TRACKING','STORE_ACTION_REQUIRED','STORE_CUSTOMER_REPLY','STORE_RECEIPT','STORE_PICKUP_READY','PAYMENT_PAID', 'RECEIPT_REJECTED', 'PRODUCT_DELIVERED', 'TICKET_REPLY', 'ADMIN_RECEIPT'].includes(event.id), text: event.template, pattern: '' }])),
}

const clean = (value: unknown, max: number) => String(value ?? '').replace(/[\u0000-\u0009\u000b-\u001f<>]/g, '').trim().slice(0, max)

function senderNumber(value: unknown): string {
  const digits = latinDigits(value).replace(/[^\d+]/g, '')
  if (!digits) return ''
  // "+98…"/"0098…" is already international; anything else is a local line (3000505, 021…, 98100…).
  const international = /^(\+|00)/.test(digits)
  const plain = digits.replace(/^\+/, '').replace(/^00/, '')
  const withCountry = international ? plain : `98${plain.replace(/^0/, '')}`
  return /^98\d{4,14}$/.test(withCountry) ? `+${withCountry}` : ''
}

/** Keeps the stored key when the form sends an empty or masked value. */
export function normalizeSmsConfig(input: Record<string, any>, previous: SmsConfig = DEFAULT_SMS): SmsConfig {
  const key = clean(input.apiKey, 300)
  const events: Record<string, SmsEventSetting> = {}
  for (const event of SMS_EVENTS) {
    const raw = input.events?.[event.id] || previous.events[event.id] || DEFAULT_SMS.events[event.id]
    const params = raw?.params === null ? undefined : raw?.params ?? previous.events[event.id]?.params
    events[event.id] = { enabled: raw?.enabled === true, text: clean(raw?.text, 500) || event.template, pattern: clean(raw?.pattern, 60).replace(/[^\w-]/g, ''), ...(params !== undefined ? { params } : {}) }
  }
  const otpTemplates: OtpTemplates = {}
  for (const { id } of OTP_GROUPS) {
    const supplied = input.otpTemplates && typeof input.otpTemplates === 'object'
    const flags = input.otpTemplateOverrides && typeof input.otpTemplateOverrides === 'object' ? input.otpTemplateOverrides : null
    const raw = supplied ? input.otpTemplates[id] : previous.otpTemplates?.[id]
    if (flags ? flags[id] !== true : !raw) continue
    if (!raw || typeof raw !== 'object') continue
    otpTemplates[id] = { text: clean(raw.text, 300), pattern: clean(raw.pattern, 60).replace(/[^\w-]/g, ''), param: clean(raw.param, 30).replace(/[^\w]/g, '') || 'code' }
  }
  const phones = Array.isArray(input.adminPhones) ? input.adminPhones : String(input.adminPhones || '').split(/[\s,،]+/)
  return {
    enabled: input.enabled === true,
    apiKey: key && !key.startsWith('••••') ? key : input.apiKey === null ? '' : previous.apiKey,
    fromNumber: senderNumber(input.fromNumber),
    otpLogin: input.otpLogin !== false,
    otpPattern: clean(input.otpPattern, 60).replace(/[^\w-]/g, ''),
    otpParam: clean(input.otpParam, 30).replace(/[^\w]/g, '') || 'code',
    otpText: clean(input.otpText, 300) || DEFAULT_SMS.otpText,
    otpTemplates,
    adminPhones: [...new Set(phones.map(normalizeMobile).filter(Boolean))].slice(0, 10),
    events,
  }
}

/** Replaces {var} placeholders; unknown placeholders are removed. */
export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => vars[name] ?? '').replace(/\n{3,}/g, '\n\n').trim()
}

/** Send only the explicitly mapped approved placeholders; old configurations retain their exact payload. */
export function eventPatternParams(def: SmsEventDef, setting: SmsEventSetting, vars: Record<string, string>): Record<string, string> {
  const mapping = setting.params ?? Object.fromEntries([...new Set([...def.vars, 'brand'])].map(name => [name, name]))
  return Object.fromEntries(Object.entries(mapping).map(([name, source]) => [name, vars[source] || '']))
}

// ------------------------------------------------------------------ OTP

export const OTP_TTL_MS = 2 * 60_000
export const OTP_RESEND_MS = 60_000
export const OTP_MAX_ATTEMPTS = 5

/** Six digits without a leading zero, from a secure random source. */
export function otpCode(random: (max: number) => number): string {
  return String(100000 + random(900000))
}

export const validOtpFormat = (code: unknown) => /^\d{6}$/.test(latinDigits(code).trim())

/** Placeholder email for accounts created by phone login (unique, never mailed). */
export const phoneEmail = (e164: string) => `${e164.replace(/^\+/, '')}@phone.mobocom.local`
export const isPhonePlaceholderEmail = (email: string) => /^98\d{10}@phone\.mobocom\.local$/.test(email)
