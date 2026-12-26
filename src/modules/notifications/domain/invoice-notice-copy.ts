import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { closeMessage, INTERVALS } from '@/modules/billing/domain/invoice-rules'
import { invoiceNoticeTranslations } from './invoice-notice-translations'
import { delayedFulfillmentTranslations } from './delayed-fulfillment-translations'

const invoice = '([A-Za-z0-9._$&-]{1,120})'
const id = '[1-9][0-9]{0,9}'
const closedKey = '^invoice:closed:' + id + '$'
const closedPath = '^/dashboard/(invoices|requests)$'
const regexText = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const template = (value: string) => '^' + regexText(value).replace('INVOICE-NUMBER', () => invoice) + '$'
const number = 'INVOICE-NUMBER'
const expiry = closeMessage('EXPIRED', number, null, false)
const expiryFx = closeMessage('EXPIRED', number, null, true)
const overdue = closeMessage('OVERDUE', number)
const fx = closeMessage('FX_RATE', number)
const rateCurrencies: Record<string, string> = { دلار: 'USD', یورو: 'EUR', پوند: 'GBP', درهم: 'AED', لیر: 'TRY', تتر: 'USDT' }
const rateDetails = 'نرخ (' + Object.keys(rateCurrencies).join('|') + '|[A-Z]{3,4}) از ([۰-۹٬]{1,24}) به ([۰-۹٬]{1,24}) تومان رسید\\. '
const intervals = new Map(INTERVALS.map(item => [item.label, item]))
const generatedInvoice = '([A-Z0-9]{1,6}-[0-9]{4}-[0-9]{6,10})'

export const invoiceNoticeTemplates = [
  { type: 'issued', key: '^invoice:issued:' + id + '$', path: '^/invoice/' + invoice + '$',
    title: '^فاکتور تازه: ([^\r\n]{0,80})$',
    body: '^(' + INTERVALS.map(item => regexText(item.label)).join('|') + '|) — فاکتور ' + invoice + ' برای شما صادر شد\\.$' },
  { type: 'expired', key: closedKey, path: closedPath, title: template(expiry.title), body: template(expiry.body) },
  { type: 'expiredFx', key: closedKey, path: closedPath, title: template(expiryFx.title), body: template(expiryFx.body) },
  { type: 'overdue', key: closedKey, path: closedPath, title: template(overdue.title), body: template(overdue.body) },
  { type: 'rateChanged', key: closedKey, path: closedPath,
    title: template(fx.title), body: '^(?:' + rateDetails + ')?' + regexText(fx.body) + '$' },
  { type: 'delayed', kind: 'DELIVERY_DELAYED', key: '^fulfillment:' + id + ':delayed$', path: '^/invoice/' + generatedInvoice + '$',
    title: '^فعال‌سازی سرویس با تأخیر روبه‌رو شد$',
    body: '^پرداخت فاکتور ' + generatedInvoice + ' تأیید شده است[.] تحویل سرویس دوباره تلاش می‌شود[.]$' },
] as const

const patterns = invoiceNoticeTemplates.map(item => ({
  type: item.type, kind: 'kind' in item ? item.kind : 'INVOICE', key: new RegExp(item.key), path: new RegExp(item.path),
  title: new RegExp(item.title), body: new RegExp(item.body),
}))

function whole(pattern: RegExp, value: string) {
  const result = pattern.exec(value)
  return result?.[0] === value ? result : null
}

const isolated = (value: string) => '\u2068' + value + '\u2069'

export function invoiceNoticeCopy(
  row: { kind: string; dedupeKey?: string; titleFa: string; bodyFa?: string; href: string },
  locale: TranslationLocale,
) {
  if ((row.kind !== 'INVOICE' && row.kind !== 'DELIVERY_DELAYED') || !row.dedupeKey || !row.bodyFa) return
  for (const item of patterns) {
    if (item.kind !== row.kind || !whole(item.key, row.dedupeKey)) continue
    const path = whole(item.path, row.href)
    if (!path) continue
    const title = whole(item.title, row.titleFa)
    const body = whole(item.body, row.bodyFa)
    if (!title || !body) continue
    const lang = languageTag(locale)
    if (item.type === 'delayed') {
      if (path[1] !== body[1]) continue
      const [title, bodyTemplate] = delayedFulfillmentTranslations[locale]
      return { title, body: bodyTemplate.replace('{number}', () => isolated(body[1])), lang, bodyLang: lang }
    }
    const [issued, closed, expired, overdue, expiredFx, rateChanged] = invoiceNoticeTranslations[locale]
    if (item.type === 'issued') {
      if (path[1] !== body[2]) continue
      const interval = intervals.get(body[1] as (typeof INTERVALS)[number]['label'])
      const period = interval && new Intl.NumberFormat(lang, {
        style: 'unit', unit: interval.days ? 'week' : 'month', unitDisplay: 'long',
      }).format(interval.days ? 1 : interval.months)
      return { title: issued.replace('{name}', () => isolated(title[1] || body[2])), body: isolated(body[2]) + (period ? ' · ' + period : ''), lang, bodyLang: lang }
    }
    const details = body[1] ? ' · ' + isolated(`${rateCurrencies[body[1]] ?? body[1]}: ${body[2]} → ${body[3]} IRT`) : ''
    return {
      title: closed.replace('{number}', () => isolated(title[1])),
      body: { expired, expiredFx, overdue, rateChanged }[item.type] + details, lang, bodyLang: lang,
    }
  }
}
