import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { FULFILMENT_LABEL, type FulfilmentStatus } from '@/modules/store/domain/store'
import { storeOrderNumberDigits } from './store-transaction-notice-copy'
import { storeStatusTranslations, type StoreStatusCopy } from './store-status-notice-translations'
import { productRecallTranslations } from './product-recall-translations'

const orderId = '[1-9][0-9]{0,9}'
const orderPathPrefix = '/dashboard/orders/'
const orderPath = '^' + orderPathPrefix + orderId + '$'
const groupedOrderNumber = '([۱-۹][۰-۹]{0,2}(?:٬[۰-۹]{3}){0,3})'
const orderDetails = '^جزئیات را در بخش سفارش‌های من ببینید[.]$'
const amendmentDetails = '^نتیجه را در بخش اصلاح مشخصات سفارش ببینید[.]$'
const tracking = '^کد رهگیری: ([^\r\n<>]{1,120})$'

const fixedTemplates = [
  { type: 'followup', key: '^store-followup-link:' + orderId + '$',
    title: '^پیگیری سفارش به گفت‌وگوی اصلی متصل شد$',
    body: '^سوابق قبلی حفظ شده است؛ پیام‌های بعدی را در گفت‌وگوی اصلی همین سفارش ارسال کنید[.]$' },
  { type: 'accepted', key: '^store-input-amendment:' + orderId + ':ACCEPTED$',
    title: '^اصلاح مشخصات سفارش پذیرفته شد$', body: amendmentDetails },
  { type: 'reviewed', key: '^store-input-amendment:' + orderId + ':REJECTED$',
    title: '^نتیجهٔ بررسی اصلاح مشخصات$', body: amendmentDetails },
  { type: 'held', key: '^store-expert-hold:' + orderId + ':' + orderId + '$',
    title: '^وضعیت سفارش ' + groupedOrderNumber + '$',
    body: '^رسیدگی سفارش موقتاً متوقف شده و در زمان تعیین‌شده پیگیری می‌شود[.]$',
    binding: 'order-title-and-dashboard-path' },
] as const

type VisibleStatus = Exclude<FulfilmentStatus, 'PENDING'>
const statusIndex = { PROCESSING: 10, PACKED: 11, SHIPPED: 12, DELIVERED: 13, CANCELLED: 14, RETURNED: 15 } as const satisfies Record<VisibleStatus, keyof StoreStatusCopy>

const fulfilmentTemplates = (Object.keys(statusIndex) as VisibleStatus[]).flatMap(status => {
  const template = {
    type: 'fulfilment', kind: status === 'DELIVERED' ? 'PRODUCT_DELIVERED' : 'ORDER_STATUS', status,
    key: '^store-order:' + orderId + ':' + status + '$', path: orderPath,
    title: '^سفارش ' + groupedOrderNumber + ': ' + FULFILMENT_LABEL[status] + '$',
    binding: 'order-title-and-dashboard-path',
  } as const
  const plain = { ...template, body: orderDetails }
  return status === 'SHIPPED' ? [plain, { ...template, body: tracking }] : [plain]
})

export const storeStatusNoticeTemplates = [
  ...fixedTemplates.map(item => ({ ...item, kind: 'ORDER_STATUS', path: orderPath } as const)),
  ...fulfilmentTemplates,
  { type: 'codeRecall', kind: 'PRODUCT_RECALL', key: '^store-code-recall:' + orderId + ':' + orderId + '$',
    path: orderPath, title: '^یکی از کدهای سفارش شما فراخوان شد$', body: '^جزئیات پیگیری و جایگزینی را در سفارش ببینید[.]$',
    binding: 'last-key-and-dashboard-path' },
  { type: 'fileRecall', kind: 'PRODUCT_RECALL', key: '^store-file-recall:(catalog|delivery):' + orderId + ':' + orderId + '$',
    path: orderPath, title: '^یکی از فایل‌های سفارش شما فراخوان شد$', body: '^وضعیت فایل را در جزئیات سفارش ببینید[.]$',
    binding: 'last-key-and-dashboard-path' },
  { type: 'codeReplaced', kind: 'PRODUCT_DELIVERED', key: '^code-replaced:' + orderId + '$',
    path: orderPath, title: '^کد سفارش شما جایگزین شد$', body: '^کد تازه در صفحهٔ سفارش شماست[.]$' },
] as const

const codeReplacedCopy: Record<TranslationLocale, readonly [title: string, body: string]> = {
  en: ['A code of your order was replaced', 'The new code is on the order page.'],
  ar: ['تم استبدال أحد رموز طلبك', 'الرمز الجديد موجود في صفحة الطلب.'],
  tr: ['Siparişinizin bir kodu değiştirildi', 'Yeni kod sipariş sayfasında.'],
  de: ['Ein Code Ihrer Bestellung wurde ersetzt', 'Der neue Code steht auf der Bestellseite.'],
  fr: ['Un code de votre commande a été remplacé', 'Le nouveau code se trouve sur la page de commande.'],
  es: ['Se sustituyó un código de tu pedido', 'El nuevo código está en la página del pedido.'],
  it: ['Un codice del tuo ordine è stato sostituito', 'Il nuovo codice è nella pagina dell’ordine.'],
  pt: ['Um código do seu pedido foi substituído', 'O novo código está na página do pedido.'],
  ru: ['Код вашего заказа был заменён', 'Новый код находится на странице заказа.'],
  uk: ['Код вашого замовлення замінили', 'Новий код доступний на сторінці замовлення.'],
  nl: ['Een code van je bestelling is vervangen', 'De nieuwe code staat op de bestelpagina.'],
  sv: ['En kod för din beställning har ersatts', 'Den nya koden finns på beställningssidan.'],
  pl: ['Kod z Twojego zamówienia został zastąpiony', 'Nowy kod znajduje się na stronie zamówienia.'],
  hi: ['आपके ऑर्डर का एक कोड बदल दिया गया है', 'नया कोड ऑर्डर पेज पर है।'],
  ur: ['آپ کے آرڈر کا ایک کوڈ بدل دیا گیا ہے', 'نیا کوڈ آرڈر کے صفحے پر ہے۔'],
  bn: ['আপনার অর্ডারের একটি কোড বদলানো হয়েছে', 'নতুন কোডটি অর্ডারের পাতায় আছে।'],
  ja: ['注文のコードが交換されました', '新しいコードは注文ページで確認できます。'],
  ko: ['주문의 코드가 교체되었습니다', '새 코드는 주문 페이지에 있습니다.'],
  'zh-cn': ['您订单中的一个兑换码已更换', '新兑换码位于订单页面。'],
  'zh-tw': ['您訂單中的一組兌換碼已更換', '新的兌換碼可在訂單頁面查看。'],
  az: ['Sifarişinizin bir kodu dəyişdirildi', 'Yeni kod sifariş səhifəsindədir.'],
  id: ['Kode pada pesanan Anda telah diganti', 'Kode yang baru ada di halaman pesanan.'],
  he: ['קוד מההזמנה שלכם הוחלף', 'הקוד החדש נמצא בדף ההזמנה.'],
  ckb: ['کۆدێکی داواکارییەکەت گۆڕدرا', 'کۆدە نوێیەکە لە پەڕەی داواکارییەکەدایە.'],
  ps: ['ستاسو د سپارښتنې یو کوډ بدل شو', 'نوی کوډ د سپارښتنې پر پاڼه دی.'],
}

const patterns = storeStatusNoticeTemplates.map(item => ({
  ...item, key: new RegExp(item.key), path: new RegExp(item.path), title: new RegExp(item.title), body: new RegExp(item.body),
}))

function whole(pattern: RegExp, value: string) {
  const match = pattern.exec(value)
  return match?.[0] === value ? match : null
}

export function storeStatusNoticeCopy(
  row: { kind: string; dedupeKey?: string; titleFa: string; bodyFa: string; href: string },
  locale: TranslationLocale,
) {
  if ((row.kind !== 'ORDER_STATUS' && row.kind !== 'PRODUCT_DELIVERED' && row.kind !== 'PRODUCT_RECALL') || !row.dedupeKey) return
  const copy = storeStatusTranslations[locale]
  const lang = languageTag(locale)
  const result = (title: string, body: string) => ({ title, body, lang, bodyLang: lang })
  for (const item of patterns) {
    if (item.kind !== row.kind || !whole(item.key, row.dedupeKey) || !whole(item.path, row.href)) continue
    const title = whole(item.title, row.titleFa)
    const body = whole(item.body, row.bodyFa)
    if (!title || !body) continue
    const keyParts = row.dedupeKey.split(':')
    const id = keyParts[1]
    if ('binding' in item && item.binding === 'order-title-and-dashboard-path') {
      const displayed = title[1].replace(/[۰-۹]/g, digit => String(storeOrderNumberDigits.indexOf(digit))).replaceAll('٬', '')
      if (displayed !== id || row.href !== orderPathPrefix + id) continue
    }
    if ('binding' in item && item.binding === 'last-key-and-dashboard-path' && row.href !== orderPathPrefix + keyParts.at(-1)) continue

    switch (item.type) {
      case 'followup': return result(copy[0], copy[1])
      case 'accepted': return result(copy[2], copy[4])
      case 'reviewed': return result(copy[3], copy[4])
      case 'codeRecall': return result(productRecallTranslations[locale][0], productRecallTranslations[locale][1])
      case 'fileRecall': return result(productRecallTranslations[locale][2], productRecallTranslations[locale][3])
      case 'codeReplaced': return result(...codeReplacedCopy[locale])
      case 'held': return result(copy[5].replace('{order}', () => Number(id).toLocaleString(lang)), copy[6])
      case 'fulfilment': return result(
        copy[7].replace('{order}', () => Number(id).toLocaleString(lang)).replace('{status}', () => copy[statusIndex[item.status]]),
        body[1] ? copy[9].replace('{tracking}', () => '\u2068' + body[1] + '\u2069') : copy[8],
      )
    }
  }
}
