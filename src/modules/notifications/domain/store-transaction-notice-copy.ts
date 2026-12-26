import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { storeOrderNoticeTranslations } from './store-order-notice-translations'
import { secureStoreNoticeCopy, secureStoreNoticeTemplates } from './secure-store-notice-copy'

type Copy = readonly [
  gift: string, giftReady: string, giftEmail: string, receipt: string, repair: string,
  receiptBody: string, ready: string, readyBody: string, reissue: string, reissueBody: string,
]

const copies: Record<TranslationLocale, Copy> = {
  en: ['Gift card purchased for {value} toman', 'The code is available in My Gift Cards.', 'The code was emailed to {value} and is also in My Gift Cards.', 'In-store invoice {value}', 'Repair invoice {value}', 'Your receipt and purchase status', 'Ready for store pickup', 'Bring the pickup code you received by SMS.', 'New pickup code', 'Your previous code is no longer valid.'],
  ar: ['تم شراء بطاقة هدية بقيمة {value} تومان', 'الرمز متاح في بطاقات الهدايا الخاصة بي.', 'أُرسل الرمز إلى {value} وهو متاح أيضًا في بطاقات الهدايا الخاصة بي.', 'فاتورة شراء من المتجر {value}', 'فاتورة إصلاح {value}', 'إيصال الشراء وحالته', 'طلبك جاهز للاستلام من المتجر', 'أحضر رمز الاستلام الذي وصلك برسالة نصية.', 'رمز استلام جديد', 'الرمز السابق لم يعد صالحًا.'],
  tr: ['{value} tümenlik hediye kartı satın alındı', 'Kod, Hediye Kartlarım bölümünde bulunur.', 'Kod {value} adresine gönderildi ve Hediye Kartlarım bölümünde de bulunur.', 'Mağaza alışverişi faturası {value}', 'Onarım faturası {value}', 'Makbuzunuz ve alışveriş durumunuz', 'Siparişiniz mağazadan teslim alınabilir', 'SMS ile aldığınız teslim alma kodunu yanınızda getirin.', 'Yeni teslim alma kodu', 'Önceki kodunuz artık geçerli değil.'],
  de: ['Geschenkkarte für {value} Toman gekauft', 'Der Code ist unter Meine Geschenkkarten verfügbar.', 'Der Code wurde an {value} gesendet und ist auch unter Meine Geschenkkarten verfügbar.', 'Rechnung für den Ladenkauf {value}', 'Reparaturrechnung {value}', 'Ihr Beleg und Kaufstatus', 'Ihre Bestellung ist im Laden abholbereit', 'Bringen Sie den per SMS erhaltenen Abholcode mit.', 'Neuer Abholcode', 'Der bisherige Code ist nicht mehr gültig.'],
  fr: ['Carte cadeau de {value} tomans achetée', 'Le code est disponible dans Mes cartes cadeaux.', 'Le code a été envoyé à {value} et figure aussi dans Mes cartes cadeaux.', 'Facture d’achat en magasin {value}', 'Facture de réparation {value}', 'Votre reçu et le statut de votre achat', 'Votre commande est prête à être retirée en magasin', 'Présentez le code de retrait reçu par SMS.', 'Nouveau code de retrait', 'Votre ancien code est désormais invalide.'],
  es: ['Tarjeta regalo de {value} tomanes comprada', 'El código está disponible en Mis tarjetas regalo.', 'El código se envió a {value} y también está en Mis tarjetas regalo.', 'Factura de compra en tienda {value}', 'Factura de reparación {value}', 'Tu recibo y el estado de la compra', 'Tu pedido está listo para recoger en tienda', 'Lleva el código de recogida que recibiste por SMS.', 'Nuevo código de recogida', 'Tu código anterior ya no es válido.'],
  it: ['Carta regalo da {value} toman acquistata', 'Il codice è disponibile in Le mie carte regalo.', 'Il codice è stato inviato a {value} ed è anche in Le mie carte regalo.', 'Fattura di acquisto in negozio {value}', 'Fattura di riparazione {value}', 'La tua ricevuta e lo stato dell’acquisto', 'Il tuo ordine è pronto per il ritiro in negozio', 'Porta il codice di ritiro ricevuto via SMS.', 'Nuovo codice di ritiro', 'Il codice precedente non è più valido.'],
  pt: ['Cartão-presente de {value} tomans comprado', 'O código está disponível em Meus cartões-presente.', 'O código foi enviado para {value} e também está em Meus cartões-presente.', 'Fatura de compra na loja {value}', 'Fatura de reparação {value}', 'O seu recibo e o estado da compra', 'A sua encomenda está pronta para levantamento na loja', 'Leve o código de levantamento que recebeu por SMS.', 'Novo código de levantamento', 'O código anterior já não é válido.'],
  ru: ['Куплена подарочная карта на {value} туманов', 'Код доступен в разделе «Мои подарочные карты».', 'Код отправлен на {value} и также доступен в разделе «Мои подарочные карты».', 'Счёт за покупку в магазине {value}', 'Счёт за ремонт {value}', 'Ваша квитанция и статус покупки', 'Ваш заказ готов к выдаче в магазине', 'Возьмите с собой код получения из СМС.', 'Новый код получения', 'Предыдущий код больше не действует.'],
  uk: ['Придбано подарункову картку на {value} туманів', 'Код доступний у розділі «Мої подарункові картки».', 'Код надіслано на {value} і він також доступний у розділі «Мої подарункові картки».', 'Рахунок за покупку в магазині {value}', 'Рахунок за ремонт {value}', 'Ваша квитанція і статус покупки', 'Ваше замовлення готове до видачі в магазині', 'Візьміть із собою код отримання із SMS.', 'Новий код отримання', 'Попередній код більше не дійсний.'],
  nl: ['Cadeaukaart van {value} toman gekocht', 'De code staat in Mijn cadeaukaarten.', 'De code is gemaild naar {value} en staat ook in Mijn cadeaukaarten.', 'Winkelfactuur {value}', 'Reparatiefactuur {value}', 'Je bon en aankoopstatus', 'Je bestelling ligt klaar in de winkel', 'Neem de afhaalcode uit de sms mee.', 'Nieuwe afhaalcode', 'Je vorige code is niet meer geldig.'],
  sv: ['Presentkort på {value} toman köpt', 'Koden finns under Mina presentkort.', 'Koden skickades till {value} och finns även under Mina presentkort.', 'Faktura för butiksköp {value}', 'Reparationsfaktura {value}', 'Ditt kvitto och köpstatus', 'Din beställning kan hämtas i butiken', 'Ta med hämtningskoden som du fick via sms.', 'Ny hämtningskod', 'Din tidigare kod gäller inte längre.'],
  pl: ['Kupiono kartę podarunkową za {value} tomanów', 'Kod jest dostępny w sekcji Moje karty podarunkowe.', 'Kod wysłano na {value}. Jest również dostępny w sekcji Moje karty podarunkowe.', 'Faktura za zakup w sklepie {value}', 'Faktura za naprawę {value}', 'Twój paragon i status zakupu', 'Twoje zamówienie jest gotowe do odbioru w sklepie', 'Zabierz ze sobą kod odbioru otrzymany SMS-em.', 'Nowy kod odbioru', 'Poprzedni kod stracił ważność.'],
  hi: ['{value} तोमान का उपहार कार्ड खरीदा गया', 'कोड मेरे उपहार कार्ड में उपलब्ध है।', 'कोड {value} पर ईमेल किया गया और मेरे उपहार कार्ड में भी उपलब्ध है।', 'स्टोर खरीद का चालान {value}', 'मरम्मत का चालान {value}', 'आपकी रसीद और खरीद की स्थिति', 'आपका ऑर्डर स्टोर से लेने के लिए तैयार है', 'एसएमएस से मिला पिकअप कोड साथ लाएँ।', 'नया पिकअप कोड', 'आपका पिछला कोड अब मान्य नहीं है।'],
  ur: ['{value} تومان کا گفٹ کارڈ خرید لیا گیا', 'کوڈ میرے گفٹ کارڈز میں دستیاب ہے۔', 'کوڈ {value} پر ای میل کر دیا گیا اور میرے گفٹ کارڈز میں بھی دستیاب ہے۔', 'دکان سے خریداری کا بل {value}', 'مرمت کا بل {value}', 'آپ کی رسید اور خریداری کی حالت', 'آپ کا آرڈر دکان سے وصول کرنے کے لیے تیار ہے', 'ایس ایم ایس سے موصول ہونے والا وصولی کوڈ ساتھ لائیں۔', 'نیا وصولی کوڈ', 'آپ کا پچھلا کوڈ اب کارآمد نہیں ہے۔'],
  bn: ['{value} তোমানের উপহার কার্ড কেনা হয়েছে', 'কোডটি আমার উপহার কার্ডে পাওয়া যাবে।', 'কোডটি {value} ঠিকানায় ইমেইল করা হয়েছে এবং আমার উপহার কার্ডেও পাওয়া যাবে।', 'দোকানে কেনাকাটার চালান {value}', 'মেরামতের চালান {value}', 'আপনার রসিদ ও কেনাকাটার অবস্থা', 'আপনার অর্ডার দোকান থেকে সংগ্রহের জন্য প্রস্তুত', 'এসএমএসে পাওয়া সংগ্রহের কোডটি সঙ্গে আনুন।', 'নতুন সংগ্রহের কোড', 'আপনার আগের কোডটি আর বৈধ নয়।'],
  ja: ['{value}トマンのギフトカードを購入しました', 'コードは「マイギフトカード」で確認できます。', 'コードを{value}にメールで送信しました。「マイギフトカード」でも確認できます。', '店頭購入の請求書 {value}', '修理の請求書 {value}', '領収書とご購入の状況', 'ご注文の商品を店舗で受け取れます', 'SMSで受け取った受取コードをご持参ください。', '新しい受取コード', '以前のコードは無効です。'],
  ko: ['{value}토만 기프트 카드를 구매했습니다', '내 기프트 카드에서 코드를 확인할 수 있습니다.', '코드를 {value}(으)로 이메일 발송했으며 내 기프트 카드에서도 확인할 수 있습니다.', '매장 구매 청구서 {value}', '수리 청구서 {value}', '영수증 및 구매 상태', '매장에서 주문을 수령할 수 있습니다', '문자로 받은 수령 코드를 지참해 주세요.', '새 수령 코드', '이전 코드는 더 이상 유효하지 않습니다.'],
  'zh-cn': ['已购买 {value} 土曼的礼品卡', '可在“我的礼品卡”中查看代码。', '代码已通过电子邮件发送至 {value}，也可在“我的礼品卡”中查看。', '门店购买发票 {value}', '维修发票 {value}', '您的收据和购买状态', '您的订单可到店自提', '请携带短信收到的提货码。', '新的提货码', '原提货码已失效。'],
  'zh-tw': ['已購買 {value} 土曼的禮品卡', '可在「我的禮品卡」查看代碼。', '代碼已透過電子郵件寄至 {value}，也可在「我的禮品卡」查看。', '門市購買發票 {value}', '維修發票 {value}', '您的收據與購買狀態', '您的訂單可到門市取貨', '請攜帶簡訊收到的取貨碼。', '新的取貨碼', '原取貨碼已失效。'],
  az: ['{value} tümənlik hədiyyə kartı alındı', 'Kod Hədiyyə kartlarım bölməsində mövcuddur.', 'Kod {value} ünvanına göndərildi və Hədiyyə kartlarım bölməsində də mövcuddur.', 'Mağaza alışının fakturası {value}', 'Təmir fakturası {value}', 'Qəbziniz və alışın vəziyyəti', 'Sifarişiniz mağazadan təhvil alınmağa hazırdır', 'SMS-lə aldığınız təhvil kodunu gətirin.', 'Yeni təhvil kodu', 'Əvvəlki kod artıq etibarlı deyil.'],
  id: ['Kartu hadiah senilai {value} toman telah dibeli', 'Kode tersedia di Kartu Hadiah Saya.', 'Kode telah dikirim ke {value} dan juga tersedia di Kartu Hadiah Saya.', 'Faktur pembelian di toko {value}', 'Faktur perbaikan {value}', 'Bukti dan status pembelian Anda', 'Pesanan Anda siap diambil di toko', 'Bawa kode pengambilan yang Anda terima melalui SMS.', 'Kode pengambilan baru', 'Kode lama tidak berlaku lagi.'],
  he: ['נרכש כרטיס מתנה בסך {value} תומאן', 'הקוד זמין באזור כרטיסי המתנה שלי.', 'הקוד נשלח אל {value} והוא זמין גם באזור כרטיסי המתנה שלי.', 'חשבונית רכישה בחנות {value}', 'חשבונית תיקון {value}', 'הקבלה וסטטוס הרכישה שלך', 'ההזמנה שלך מוכנה לאיסוף בחנות', 'יש להביא את קוד האיסוף שהתקבל במסרון.', 'קוד איסוף חדש', 'הקוד הקודם כבר אינו בתוקף.'],
  ckb: ['کارتی دیاری بە {value} تمەن کڕدرا', 'کۆدەکە لە بەشی کارتەکانی دیاریی من بەردەستە.', 'کۆدەکە بۆ {value} نێردرا و لە بەشی کارتەکانی دیاریی منیش بەردەستە.', 'پسووڵەی کڕین لە فرۆشگا {value}', 'پسووڵەی چاککردنەوە {value}', 'پسووڵە و دۆخی کڕینەکەت', 'داواکارییەکەت بۆ وەرگرتن لە فرۆشگا ئامادەیە', 'کۆدی وەرگرتن کە بە پەیامی کورت وەرتگرتووە لەگەڵ خۆت بیهێنە.', 'کۆدی نوێی وەرگرتن', 'کۆدەکەی پێشوو چیتر بەکار نایەت.'],
  ps: ['د {value} تومانو ډالۍ کارت وپېرودل شو', 'کوډ زما د ډالۍ کارتونو په برخه کې شته.', 'کوډ {value} ته برېښنالیک شو او زما د ډالۍ کارتونو په برخه کې هم شته.', 'له پلورنځي د پېر بل {value}', 'د ترمیم بل {value}', 'ستاسو رسید او د پېر حالت', 'ستاسو فرمایش په پلورنځي کې اخیستلو ته چمتو دی', 'په SMS کې ترلاسه شوی د اخیستلو کوډ درسره راوړئ.', 'د اخیستلو نوی کوډ', 'ستاسو پخوانی کوډ نور اعتبار نه لري.'],
}

const orderId = '[1-9][0-9]{0,9}'
const receiptPath = '^/receipt/store/[a-f0-9]{48}$'
const invoiceNumber = '([^\\r\\n]+)'
const receiptBody = '^رسید و وضعیت خرید شما$'
const giftTitle = '^کارت هدیهٔ ([۰-۹0-9٬,]+) تومانی خریداری شد$'
const giftKey = '^gift-card:bought:' + orderId + '$'
const giftPath = '^/dashboard/gift-cards$'
const groupedOrderNumber = '([۱-۹][۰-۹]{0,2}(?:٬[۰-۹]{3}){0,3})'
const orderConversationKey = '^store-order:' + orderId
const ticketPath = '^/dashboard/tickets/' + orderId + '$'
export const storeOrderNumberDigits = '۰۱۲۳۴۵۶۷۸۹٬'
const adminOrderPath = '/admin/store/orders/'

const templates = [
  { type: 'giftReady', kind: 'GIFT_CARD', key: giftKey, path: giftPath, title: giftTitle,
    body: '^کد کارت در «کارت‌های هدیهٔ من» در دسترس است\\.$' },
  { type: 'giftEmail', kind: 'GIFT_CARD', key: giftKey, path: giftPath, title: giftTitle,
    body: '^کد برای ([^@[:space:]]+@[^@[:space:]]+\\.[^@[:space:]]+) ایمیل شد و در «کارت‌های هدیهٔ من» هم هست\\.$' },
  { type: 'receipt', kind: 'STORE_RECEIPT', key: '^counter:receipt:' + orderId + '$', path: receiptPath, title: '^فاکتور خرید حضوری ' + invoiceNumber + '$', body: receiptBody },
  { type: 'repair', kind: 'STORE_RECEIPT', key: '^counter:receipt:' + orderId + '$', path: receiptPath, title: '^فاکتور تعمیر ' + invoiceNumber + '$', body: receiptBody },
  { type: 'ready', kind: 'STORE_PICKUP_READY', key: '^pickup:ready:' + orderId + '$', path: receiptPath,
    title: '^سفارش شما آمادهٔ تحویل از فروشگاه است$', body: '^برای مراجعه، کد تحویل پیامک‌شده را همراه داشته باشید\\.$' },
  { type: 'reissue', kind: 'STORE_PICKUP_READY', key: '^pickup:reissue:' + orderId + ':[a-f0-9]{64}$', path: receiptPath,
    title: '^کد تازهٔ تحویل سفارش شما$', body: '^کد قبلی دیگر معتبر نیست\\.$' },
  { type: 'action', kind: 'STORE_ACTION_REQUIRED', key: orderConversationKey + ':action:' + orderId + '$', path: ticketPath,
    title: '^سفارش ' + groupedOrderNumber + ' منتظر پاسخ شماست$',
    body: '^برای ادامهٔ انجام سفارش، پیام کارشناس را در گفت‌وگوی سفارش پاسخ دهید\\.$', binding: 'order-title' },
  { type: 'reply', kind: 'STORE_CUSTOMER_REPLY', key: orderConversationKey + ':customer:' + orderId + '$',
    path: '^' + adminOrderPath + orderId + '$', title: '^پاسخ مشتری سفارش ' + groupedOrderNumber + '$',
    body: '^مشتری پاسخ داد؛ گفت‌وگوی سفارش را بررسی کنید\\.$', binding: 'order-title-and-path' },
  { type: 'reminder', kind: 'STORE_ACTION_REQUIRED', key: orderConversationKey + ':action:' + orderId + ':reminder$', path: ticketPath,
    title: '^یادآوری پاسخ سفارش ' + groupedOrderNumber + '$',
    body: '^کارشناس برای ادامهٔ انجام سفارش منتظر پاسخ شماست\\.$', binding: 'order-title' },
  { type: 'digitalGift', kind: 'STORE_DIGITAL_GIFT', key: '^store:gift:' + orderId + '$', path: '^/dashboard/purchases$',
    title: '^هدیهٔ دیجیتال شما آماده است$', body: '^هدیه را در حساب کاربری خود باز کنید\\.$' },
] as const

export const storeTransactionTemplates = [...templates, ...secureStoreNoticeTemplates] as const

const patterns = templates.map(template => ({
  ...template,
  key: new RegExp(template.key), path: new RegExp(template.path),
  title: new RegExp(template.title), body: new RegExp(template.body.replaceAll('[:space:]', '\\s')),
}))

function whole(pattern: RegExp, value: string) {
  const match = pattern.exec(value)
  return match?.[0] === value ? match : undefined
}

export function storeTransactionNoticeCopy(
  notice: { kind: string; dedupeKey?: string; titleFa: string; bodyFa: string; href: string },
  locale: TranslationLocale,
  surface: 'inbox' | 'delivery' = 'inbox',
) {
  if (!notice.dedupeKey) return undefined
  if (notice.kind === 'ORDER_REFUND') return refundNoticeCopy(notice, locale, surface)
  if (notice.kind === 'STORE_INPUT_READY' || notice.dedupeKey.startsWith('store-secure')) return secureStoreNoticeCopy(notice, locale)
  const [gift, giftReady, giftEmail, receipt, repair, receiptBody, ready, readyBody, reissue, reissueBody] = copies[locale]
  const [action, actionBody, reply, replyBody, reminder, reminderBody, digitalGift, digitalGiftBody] = storeOrderNoticeTranslations[locale]
  const lang = languageTag(locale)
  const copy = (title: string, body: string) => ({ title, body, lang, bodyLang: lang })
  const withValue = (template: string, value: string) => template.replace('{value}', () => value)
  for (const template of patterns) {
    if (template.kind !== notice.kind || !whole(template.key, notice.dedupeKey) || !whole(template.path, notice.href)) continue
    const title = whole(template.title, notice.titleFa)
    const body = whole(template.body, notice.bodyFa)
    if (!title || !body) continue
    if ('binding' in template) {
      const expectedOrder = notice.dedupeKey.split(':')[1]
      const displayedOrder = title[1].replace(/[۰-۹]/g, digit => String(storeOrderNumberDigits.indexOf(digit))).replaceAll('٬', '')
      if (displayedOrder !== expectedOrder) continue
      if (template.binding === 'order-title-and-path' && notice.href !== adminOrderPath + expectedOrder) continue
    }
    switch (template.type) {
      case 'giftReady': return copy(withValue(gift, title[1]), giftReady)
      case 'giftEmail': return copy(withValue(gift, title[1]), withValue(giftEmail, body[1]))
      case 'receipt': return copy(withValue(receipt, title[1]), receiptBody)
      case 'repair': return copy(withValue(repair, title[1]), receiptBody)
      case 'ready': return copy(ready, readyBody)
      case 'reissue': return copy(reissue, reissueBody)
      case 'action': return copy(withValue(action, title[1]), actionBody)
      case 'reply': return copy(withValue(reply, title[1]), replyBody)
      case 'reminder': return copy(withValue(reminder, title[1]), reminderBody)
      case 'digitalGift': return copy(digitalGift, digitalGiftBody)
    }
  }
}
import { refundNoticeCopy } from './refund-notice-copy'
