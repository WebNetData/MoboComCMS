import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { refundNoticeTranslations } from './refund-notice-translations'

const id = '[1-9][0-9]{0,9}'
const orderPath = '/dashboard/orders/'

export const refundNoticeTemplates = [
  { owner: 'billing', key: '^invoice-refund:' + id + '$', path: '^' + orderPath + id + '$',
    title: '^بازپرداخت فاکتور ([^\r\n]{1,255})$', body: '^بازپرداخت ([۰-۹٬٫]{1,60} (?:تومان|[A-Z]{3})) ثبت شد و سفارش شما بسته شد\\.$',
    bindOrder: false },
  { owner: 'store', key: '^store-express-deadline:' + id + '$', path: '^' + orderPath + id + '$',
    title: '^هزینهٔ سرویس فوری برگشت$', body: '^هزینهٔ سرویس فوری به کیف پول شما برگشت و رسیدگی به سفارش ادامه دارد\\.$',
    bindOrder: true },
] as const

const patterns = refundNoticeTemplates.map(template => ({
  ...template, key: new RegExp(template.key), path: new RegExp(template.path),
  title: new RegExp(template.title), body: new RegExp(template.body),
}))

export function refundNoticeCopy(
  notice: { kind: string; dedupeKey?: string; titleFa: string; bodyFa: string; href: string },
  locale: TranslationLocale,
) {
  if (notice.kind !== 'ORDER_REFUND' || !notice.dedupeKey) return
  for (const template of patterns) {
    if (template.key.exec(notice.dedupeKey)?.[0] !== notice.dedupeKey || template.path.exec(notice.href)?.[0] !== notice.href) continue
    const titleMatch = template.title.exec(notice.titleFa)
    const bodyMatch = template.body.exec(notice.bodyFa)
    if (!titleMatch || !bodyMatch || titleMatch[0] !== notice.titleFa || bodyMatch[0] !== notice.bodyFa) continue
    if (template.bindOrder && notice.href !== orderPath + notice.dedupeKey.split(':')[1]) continue
    const [invoiceTitle, invoiceBody, expressTitle, expressBody] = refundNoticeTranslations[locale]
    const lang = languageTag(locale)
    const title = template.bindOrder ? expressTitle : invoiceTitle.replace('{invoice}', () => titleMatch[1])
    const body = template.bindOrder ? expressBody : invoiceBody.replace('{amount}', () => bodyMatch[1])
    return { title, body, lang, bodyLang: lang }
  }
}
