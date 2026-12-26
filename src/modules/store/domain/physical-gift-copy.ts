import type { TranslationLocale } from '@/i18n/publication-languages'

type Language = 'fa' | TranslationLocale
type GiftCopy = readonly [title: string, recipient: string, wrapped: string, receipt: string]

const rows: Record<Language, GiftCopy> = {
  fa: ['سفارش هدیه', 'برای', 'با بسته‌بندی هدیه', 'مشاهده و چاپ رسید هدیه بدون قیمت'],
  en: ['Gift order', 'For', 'Gift wrapping included', 'View and print the gift receipt without prices'],
  ar: ['طلب هدية', 'إلى', 'مع تغليف الهدية', 'عرض وطباعة إيصال الهدية دون الأسعار'],
  tr: ['Hediye siparişi', 'Alıcı', 'Hediye paketi dahil', 'Fiyatsız hediye fişini görüntüle ve yazdır'],
  de: ['Geschenkbestellung', 'Für', 'Mit Geschenkverpackung', 'Geschenkbeleg ohne Preise anzeigen und drucken'],
  fr: ['Commande cadeau', 'Pour', 'Avec emballage cadeau', 'Afficher et imprimer le reçu cadeau sans prix'],
  es: ['Pedido de regalo', 'Para', 'Con envoltorio de regalo', 'Ver e imprimir el recibo de regalo sin precios'],
  it: ['Ordine regalo', 'Per', 'Con confezione regalo', 'Visualizza e stampa la ricevuta regalo senza prezzi'],
  pt: ['Pedido para presente', 'Para', 'Com embalagem de presente', 'Ver e imprimir o recibo de presente sem preços'],
  ru: ['Подарочный заказ', 'Для', 'С подарочной упаковкой', 'Посмотреть и распечатать подарочный чек без цен'],
  uk: ['Подарункове замовлення', 'Для', 'З подарунковим пакуванням', 'Переглянути й надрукувати подарунковий чек без цін'],
  nl: ['Cadeaubestelling', 'Voor', 'Met cadeauverpakking', 'Cadeaubon zonder prijzen bekijken en afdrukken'],
  sv: ['Presentbeställning', 'Till', 'Med presentinslagning', 'Visa och skriv ut presentkvittot utan priser'],
  pl: ['Zamówienie na prezent', 'Dla', 'Z opakowaniem prezentowym', 'Wyświetl i wydrukuj paragon prezentowy bez cen'],
  hi: ['उपहार का ऑर्डर', 'प्राप्तकर्ता', 'उपहार की पैकिंग शामिल है', 'कीमतों के बिना उपहार रसीद देखें और प्रिंट करें'],
  ur: ['تحفے کا آرڈر', 'وصول کنندہ', 'تحفے کی پیکنگ کے ساتھ', 'قیمتوں کے بغیر تحفے کی رسید دیکھیں اور پرنٹ کریں'],
  bn: ['উপহারের অর্ডার', 'প্রাপক', 'উপহারের মোড়কসহ', 'দাম ছাড়া উপহারের রসিদ দেখুন ও ছাপান'],
  ja: ['ギフト注文', '贈り先', 'ギフト包装あり', '価格なしのギフトレシートを表示・印刷'],
  ko: ['선물 주문', '받는 사람', '선물 포장 포함', '가격이 없는 선물 영수증 보기 및 인쇄'],
  'zh-cn': ['礼品订单', '收礼人', '含礼品包装', '查看并打印不含价格的礼品收据'],
  'zh-tw': ['禮品訂單', '收禮人', '含禮品包裝', '查看並列印不含價格的禮品收據'],
  az: ['Hədiyyə sifarişi', 'Alıcı', 'Hədiyyə qablaşdırması ilə', 'Qiymətsiz hədiyyə qəbzinə bax və çap et'],
  id: ['Pesanan hadiah', 'Untuk', 'Dengan bungkus hadiah', 'Lihat dan cetak tanda terima hadiah tanpa harga'],
  he: ['הזמנת מתנה', 'עבור', 'כולל אריזת מתנה', 'הצגה והדפסה של קבלת מתנה ללא מחירים'],
  ckb: ['داواکاریی دیاری', 'بۆ', 'لەگەڵ پێچانی دیاری', 'پسولەی دیاری بێ نرخ ببینە و چاپی بکە'],
  ps: ['د ډالۍ سپارښتنه', 'لپاره', 'د ډالۍ له بسته‌بندۍ سره', 'د بیو پرته د ډالۍ رسید وګورئ او چاپ یې کړئ'],
}

type ReceiptCopy = readonly [title: string, print: string, items: string]
const receiptRows: Record<Language, ReceiptCopy> = {
  fa: ['رسید هدیه', 'چاپ رسید هدیه', 'کالاهای هدیه'],
  en: ['Gift receipt', 'Print gift receipt', 'Gift items'],
  ar: ['إيصال الهدية', 'طباعة إيصال الهدية', 'أصناف الهدية'],
  tr: ['Hediye fişi', 'Hediye fişini yazdır', 'Hediye ürünleri'],
  de: ['Geschenkbeleg', 'Geschenkbeleg drucken', 'Geschenkartikel'],
  fr: ['Reçu cadeau', 'Imprimer le reçu cadeau', 'Articles offerts'],
  es: ['Recibo de regalo', 'Imprimir el recibo de regalo', 'Artículos de regalo'],
  it: ['Ricevuta regalo', 'Stampa la ricevuta regalo', 'Articoli del regalo'],
  pt: ['Recibo de presente', 'Imprimir o recibo de presente', 'Itens do presente'],
  ru: ['Подарочный чек', 'Распечатать подарочный чек', 'Товары в подарке'],
  uk: ['Подарунковий чек', 'Надрукувати подарунковий чек', 'Подарункові товари'],
  nl: ['Cadeaubon', 'Cadeaubon afdrukken', 'Cadeauartikelen'],
  sv: ['Presentkvitto', 'Skriv ut presentkvittot', 'Presentartiklar'],
  pl: ['Paragon prezentowy', 'Wydrukuj paragon prezentowy', 'Artykuły prezentowe'],
  hi: ['उपहार रसीद', 'उपहार रसीद प्रिंट करें', 'उपहार की वस्तुएँ'],
  ur: ['تحفے کی رسید', 'تحفے کی رسید پرنٹ کریں', 'تحفے کی اشیا'],
  bn: ['উপহারের রসিদ', 'উপহারের রসিদ ছাপান', 'উপহারের পণ্য'],
  ja: ['ギフトレシート', 'ギフトレシートを印刷', 'ギフト商品'],
  ko: ['선물 영수증', '선물 영수증 인쇄', '선물 상품'],
  'zh-cn': ['礼品收据', '打印礼品收据', '礼品商品'],
  'zh-tw': ['禮品收據', '列印禮品收據', '禮品商品'],
  az: ['Hədiyyə qəbzi', 'Hədiyyə qəbzini çap et', 'Hədiyyə məhsulları'],
  id: ['Tanda terima hadiah', 'Cetak tanda terima hadiah', 'Barang hadiah'],
  he: ['קבלת מתנה', 'הדפסת קבלת המתנה', 'פריטי מתנה'],
  ckb: ['پسولەی دیاری', 'پسولەی دیاری چاپ بکە', 'کاڵاکانی دیاری'],
  ps: ['د ډالۍ رسید', 'د ډالۍ رسید چاپ کړئ', 'د ډالۍ توکي'],
}

export function physicalGiftCopy(locale: Language) {
  const [title, recipient, wrapped, receipt] = rows[locale]
  return { title, recipient, wrapped, receipt }
}

export function physicalGiftReceiptCopy(locale: Language) {
  const [title, print, items] = receiptRows[locale]
  return { title, print, items }
}

export function physicalGiftCoverage(locales: readonly TranslationLocale[]) {
  return { total: rows.fa.length + receiptRows.fa.length,
    live: Object.fromEntries(locales.map(locale => [locale, [...rows[locale], ...receiptRows[locale]].filter(text => text.trim()).length])) }
}
