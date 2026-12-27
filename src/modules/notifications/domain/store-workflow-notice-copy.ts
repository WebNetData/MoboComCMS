import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { storeWorkflowTranslations } from './store-workflow-notice-translations'

const id = '[1-9][0-9]{0,9}'
const orderTitleNumber = '([۱-۹][۰-۹]{0,2}(?:٬[۰-۹]{3}){0,3})'
const staffOrder = '/admin/store/orders/'
const orderPath = '^' + staffOrder + id + '$'
const consultationBody = '^مشاورهٔ داخلی سفارش را بررسی کنید[.]$'
const consultationDecision = '^store-consultation:' + id + ':decision$'

export const storeWorkflowNoticeTemplates = [
  { index: 0, kind: 'ORDER_LATE', key: '^store-order:' + id + ':late$', path: orderPath,
    title: '^سفارش ' + orderTitleNumber + ' از زمان وعده‌داده گذشته است$', body: '^مشتری منتظر تحویل است؛ سفارش را تکمیل کنید[.]$',
    binding: 'order-title-and-path' },
  { index: 1, kind: 'STORE_EXPERT_FOLLOWUP', key: '^store-expert-followup:' + id + ':' + id + '$', path: orderPath,
    title: '^زمان پیگیری سفارش ' + orderTitleNumber + ' رسیده است$', body: '^گفت‌وگوی سفارش را بررسی و مرحلهٔ بعد را مشخص کنید[.]$',
    binding: 'order-title-and-path' },
  { index: 2, kind: 'STORE_EXPERT_CONSULTATION', key: '^store-consultation:' + id + ':request$', path: '^/admin/store/consultations$',
    title: '^دعوت به مشاورهٔ داخلی$', body: '^یک پرسش غیرمحرمانه برای بررسی شما ثبت شده است[.]$', binding: null },
  { index: 3, kind: 'STORE_EXPERT_CONSULTATION', key: consultationDecision, path: orderPath,
    title: '^پاسخ مشاوره ثبت شد$', body: consultationBody, binding: null },
  { index: 4, kind: 'STORE_EXPERT_CONSULTATION', key: consultationDecision, path: orderPath,
    title: '^دعوت مشاوره پذیرفته نشد$', body: consultationBody, binding: null },
] as const

const patterns = storeWorkflowNoticeTemplates.map(template => ({
  ...template, key: new RegExp(template.key), path: new RegExp(template.path),
  title: new RegExp(template.title), body: new RegExp(template.body),
}))

function whole(pattern: RegExp, value: string) {
  const match = pattern.exec(value)
  return match?.[0] === value ? match : undefined
}

export function storeWorkflowNoticeCopy(
  row: { kind: string; dedupeKey?: string; titleFa: string; bodyFa: string; href: string },
  locale: TranslationLocale,
) {
  if (!row.dedupeKey) return
  for (const template of patterns) {
    if (template.kind !== row.kind || !whole(template.key, row.dedupeKey) || !whole(template.path, row.href) ||
        !whole(template.body, row.bodyFa)) continue
    const sourceTitle = whole(template.title, row.titleFa)
    if (!sourceTitle) continue
    const [late, followup, request, answer, decline, lateBody, followupBody, requestBody, decisionBody] = storeWorkflowTranslations[locale]
    const titles = [late, followup, request, answer, decline]
    const bodies = [lateBody, followupBody, requestBody, decisionBody, decisionBody]
    let title = titles[template.index]
    const lang = languageTag(locale)
    if (template.binding) {
      const id = row.dedupeKey.split(':')[1]
      const number = Number(id)
      if (row.href !== staffOrder + id || sourceTitle[1] !== number.toLocaleString('fa-IR')) continue
      title = title.replace('{order}', () => new Intl.NumberFormat(lang).format(number))
    }
    return { title, body: bodies[template.index], lang, bodyLang: lang }
  }
}
