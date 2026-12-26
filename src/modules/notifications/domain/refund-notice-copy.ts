import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { refundNoticeTranslations } from './refund-notice-translations'
import { customerOrderJourneyCopy } from '@/modules/store/domain/customer-order-journey-copy'
import { RETURN_STATUS_LABEL } from '@/modules/store/domain/returns'

const id = '[1-9][0-9]{0,9}'
const orderPath = '/dashboard/orders/'
const requestNumber = '(RMA-[0-9]{6,10})'
const requestTitle = '^درخواست ' + requestNumber + ': '
const approvedBody = '^درخواست شما تأیید شد\\.(?: (.+))? پس از دریافت کالا، مبلغ به کیف پول شما برمی‌گردد\\.$'
const rejectedBody = '^درخواست شما رد شد: (.*)$'

const walletAfterReceipt: Record<TranslationLocale, string> = {
  en: 'The amount will be credited to your wallet after the store receives the item.',
  ar: 'سيُضاف المبلغ إلى محفظتك بعد استلام المتجر للمنتج.',
  tr: 'Ürün mağazaya ulaştıktan sonra tutar cüzdanınıza iade edilecektir.',
  de: 'Sobald der Artikel beim Shop eingegangen ist, wird der Betrag Ihrem Guthaben gutgeschrieben.',
  fr: 'Le montant sera crédité sur votre portefeuille après réception de l’article par la boutique.',
  es: 'El importe se abonará en tu monedero cuando la tienda reciba el artículo.',
  it: 'L’importo sarà accreditato sul tuo portafoglio dopo che il negozio avrà ricevuto l’articolo.',
  pt: 'O valor será creditado na tua carteira após a loja receber o artigo.',
  ru: 'Сумма поступит в ваш кошелёк после того, как магазин получит товар.',
  uk: 'Суму буде зараховано на ваш гаманець після отримання товару магазином.',
  nl: 'Het bedrag wordt aan je portemonnee toegevoegd zodra de winkel het artikel heeft ontvangen.',
  sv: 'Beloppet sätts in i din plånbok när butiken har tagit emot varan.',
  pl: 'Po otrzymaniu produktu przez sklep środki zostaną zwrócone do Twojego portfela.',
  hi: 'स्टोर को वस्तु मिलने के बाद राशि आपके वॉलेट में जमा की जाएगी।',
  bn: 'দোকান পণ্যটি পাওয়ার পর টাকাটি আপনার ওয়ালেটে জমা হবে।',
  ja: '店舗が商品を受け取った後、代金がウォレットに返金されます。',
  ko: '매장에서 상품을 받은 후 금액이 지갑으로 환불됩니다.',
  'zh-cn': '商店收到商品后，款项将退回您的钱包。',
  'zh-tw': '商店收到商品後，款項將退回您的錢包。',
  az: 'Məhsul mağazaya çatdıqdan sonra məbləğ cüzdanınıza qaytarılacaq.',
  id: 'Dana akan dikembalikan ke dompet Anda setelah toko menerima barang.',
  ur: 'دکان کو چیز موصول ہونے کے بعد رقم آپ کے والیٹ میں واپس جمع کر دی جائے گی۔',
  he: 'הסכום יוחזר לארנק שלך לאחר שהחנות תקבל את הפריט.',
  ckb: 'دوای ئەوەی فرۆشگا کاڵاکە وەردەگرێت، بڕەکە دەگەڕێندرێتەوە بۆ جزدانەکەت.',
  ps: 'کله چې پلورنځی توکی ترلاسه کړي، پیسې به بېرته ستاسې بټوې ته واچول شي.',
}

export const refundNoticeTemplates = [
  { owner: 'billing', key: '^invoice-refund:' + id + '$', path: '^' + orderPath + id + '$',
    title: '^بازپرداخت فاکتور ([^\r\n]{1,255})$', body: '^بازپرداخت ([۰-۹٬٫]{1,60} (?:تومان|[A-Z]{3})) ثبت شد و سفارش شما بسته شد\\.$',
    bindOrder: false, variant: 'invoice' },
  { owner: 'store', key: '^store-express-deadline:' + id + '$', path: '^' + orderPath + id + '$',
    title: '^هزینهٔ سرویس فوری برگشت$', body: '^هزینهٔ سرویس فوری به کیف پول شما برگشت و رسیدگی به سفارش ادامه دارد\\.$',
    bindOrder: true, variant: 'express' },
  { owner: 'store', key: '^return:' + id + ':REFUNDED$', path: '^' + orderPath + id + '$',
    title: '^برگشت وجه ' + requestNumber + '$',
    body: '^([۰-۹٬٫]{1,60} (?:تومان|[A-Z]{3})) بابت سفارش ([۰-۹٬]{1,20}) به (نقد|کارت|کیف پول) برگشت داده شد\\.$',
    bindOrder: false, variant: 'store-return' },
  { owner: 'store', key: '^return:' + id + ':APPROVED$', path: '^' + orderPath + id + '$',
    title: requestTitle + RETURN_STATUS_LABEL.APPROVED + '$', body: approvedBody,
    bindOrder: false, variant: 'return-approved' },
  { owner: 'store', key: '^return:' + id + ':REJECTED$', path: '^' + orderPath + id + '$',
    title: requestTitle + RETURN_STATUS_LABEL.REJECTED + '$', body: rejectedBody,
    bindOrder: false, variant: 'return-rejected' },
] as const

const patterns = refundNoticeTemplates.map(template => ({
  ...template, key: new RegExp(template.key), path: new RegExp(template.path),
  title: new RegExp(template.title), body: new RegExp(template.body, 's'),
}))

export function refundNoticeCopy(
  notice: { kind: string; dedupeKey?: string; titleFa: string; bodyFa: string; href: string },
  locale: TranslationLocale,
  surface: 'inbox' | 'delivery' = 'inbox',
) {
  if (notice.kind !== 'ORDER_REFUND' || !notice.dedupeKey) return
  for (const template of patterns) {
    if (template.key.exec(notice.dedupeKey)?.[0] !== notice.dedupeKey || template.path.exec(notice.href)?.[0] !== notice.href) continue
    const titleMatch = template.title.exec(notice.titleFa)
    const bodyMatch = template.body.exec(notice.bodyFa)
    if (!titleMatch || !bodyMatch || titleMatch[0] !== notice.titleFa || bodyMatch[0] !== notice.bodyFa) continue
    if (template.bindOrder && notice.href !== orderPath + notice.dedupeKey.split(':')[1]) continue
    const lang = languageTag(locale)
    if (template.variant === 'store-return') {
      const request = notice.dedupeKey.split(':')[1]
      const order = bodyMatch[2].replace(/٬/g, '').replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
      if (titleMatch[1] !== 'RMA-' + request.padStart(6, '0') || notice.href !== orderPath + order) continue
      const copy = customerOrderJourneyCopy(locale)
      const destination = bodyMatch[3] === 'نقد' ? copy.refundedCash : bodyMatch[3] === 'کارت' ? copy.refundedCard : copy.refundedWallet
      return { title: `${copy.refunded} · ${titleMatch[1]}`, body: `${bodyMatch[1]} · ${destination}`, lang, bodyLang: lang }
    }
    if (template.variant === 'return-approved' || template.variant === 'return-rejected') {
      if (surface === 'delivery') continue
      const request = notice.dedupeKey.split(':')[1]
      if (titleMatch[1] !== 'RMA-' + request.padStart(6, '0') || [...(bodyMatch[1] || '')].length > 1000) continue
      const copy = customerOrderJourneyCopy(locale)
      const approved = template.variant === 'return-approved'
      const label = approved ? copy.approved : copy.rejected
      return { title: `${label} · ${titleMatch[1]}`, body: approved ? walletAfterReceipt[locale] : '',
        lang, bodyLang: lang, note: bodyMatch[1] || '' }
    }
    const [invoiceTitle, invoiceBody, expressTitle, expressBody] = refundNoticeTranslations[locale]
    const title = template.variant === 'express' ? expressTitle : invoiceTitle.replace('{invoice}', () => titleMatch[1])
    const body = template.variant === 'express' ? expressBody : invoiceBody.replace('{amount}', () => bodyMatch[1])
    return { title, body, lang, bodyLang: lang }
  }
}
