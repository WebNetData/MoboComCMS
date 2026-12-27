import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { storeFulfillmentTranslations } from './store-fulfillment-translations'

const id = '[1-9][0-9]{0,9}'
const customerOrder = '^/dashboard/orders/' + id + '$'
const staffOrder = '^/admin/store/orders/' + id + '$'

export const storeFulfillmentNoticeTemplates = [
  { index: 0, kind: 'PRODUCT_DELIVERED', key: '^store-line:' + id + ':delivered$', path: customerOrder,
    title: '^یکی از محصولات سفارش شما آماده شد$', body: '^اطلاعات تحویل در سفارش و کتابخانهٔ محصولات مجازی شما در دسترس است[.]$' },
  { index: 1, kind: 'PRODUCT_DELIVERED', key: '^store-line:' + id + ':revision:' + id + '$', path: customerOrder,
    title: '^اصلاحیهٔ تحویل سفارش شما آماده است$', body: '^نسخهٔ تازه و سابقهٔ تحویل در سفارش شما در دسترس است[.]$' },
  { index: 2, kind: 'STORE_SERVICE_UPDATE', key: '^store-charge-paid:' + id + ':' + id + '$', path: staffOrder,
    title: '^هزینه تکمیلی سفارش پرداخت شد$', body: '^برای ادامه کار، سفارش را بررسی کنید[.]$' },
  { index: 3, kind: 'STORE_DELIVERY_ATTENTION', key: '^store-delivery-attention:' + id + ':[1-9][0-9]{0,15}$', path: staffOrder,
    title: '^سفارش بدون به‌روزرسانی تحویل$', body: '^$', binding: 'first-key-and-admin-path' },
  { index: 4, kind: 'STORE_DELIVERY_FEEDBACK', key: '^store-delivery-feedback:' + id + '$', path: customerOrder,
    title: '^از خریدتان چه تجربه‌ای داشتید؟$', body: '^برای ثبت نظر دربارهٔ خرید، جزئیات سفارش را باز کنید[.]$',
    binding: 'first-key-and-dashboard-path' },
  { index: 5, kind: 'STORE_EXPERT_FOLLOWUP', key: '^store-express-assign:' + id + '$', path: staffOrder,
    title: '^سفارش فوری به شما واگذار شد$', body: '^مهلت شروع کار را در سفارش بررسی کنید[.]$', binding: 'first-key-and-admin-path' },
] as const

const templates = storeFulfillmentNoticeTemplates.map(template => ({
  ...template, key: new RegExp(template.key), path: new RegExp(template.path),
  title: new RegExp(template.title), body: new RegExp(template.body),
}))

const fullMatch = (pattern: RegExp, value: string) => pattern.exec(value)?.[0] === value

export function storeFulfillmentNoticeCopy(row: { kind: string; dedupeKey?: string; titleFa: string; bodyFa: string; href: string }, locale: TranslationLocale) {
  if (!row.dedupeKey) return
  for (const template of templates) {
    if (template.kind !== row.kind || !fullMatch(template.key, row.dedupeKey) || !fullMatch(template.path, row.href) ||
        !fullMatch(template.title, row.titleFa) || !fullMatch(template.body, row.bodyFa)) continue
    const binding = 'binding' in template ? template.binding : undefined
    if (binding) {
      const base = binding === 'first-key-and-admin-path' ? '/admin/store/orders/' : '/dashboard/orders/'
      if (row.href !== base + row.dedupeKey.split(':')[1]) continue
    }
    const [title, body] = storeFulfillmentTranslations[locale][template.index]
    const lang = languageTag(locale)
    return { title, body, lang, bodyLang: lang }
  }
}
