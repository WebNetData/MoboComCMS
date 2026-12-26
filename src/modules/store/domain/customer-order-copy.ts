import type { TranslationLocale } from '@/i18n/publication-languages'
import { storeStatusTranslations } from '@/modules/notifications/domain/store-status-notice-translations'
import { FULFILMENT_LABEL, type FulfilmentStatus } from './store'

const keys = [
  'orders', 'details', 'date', 'total', 'trackingCode', 'items', 'address', 'recipient',
  'phone', 'postalCode', 'summary', 'history', 'unpaid', 'refunded', 'partial', 'steps',
] as const
type Copy = Record<(typeof keys)[number], string>
type TextRow<Fields> = { readonly [Index in keyof Fields]: string }

const rows: Record<'fa' | TranslationLocale, TextRow<typeof keys>> = {
  fa: ['سفارش‌ها', 'جزئیات سفارش', 'تاریخ ثبت', 'مبلغ کل', 'کد رهگیری مرسوله', 'کالاها', 'آدرس تحویل', 'گیرنده', 'موبایل', 'کد پستی', 'جمع سفارش', 'تاریخچهٔ سفارش', 'در انتظار پرداخت', 'بازپرداخت شد', 'تحویل بخشی از سفارش', 'مراحل سفارش'],
  en: ['Orders', 'Order details', 'Order date', 'Total amount', 'Shipment tracking code', 'Items', 'Delivery address', 'Recipient', 'Mobile number', 'Postal code', 'Order summary', 'Order history', 'Awaiting payment', 'Refunded', 'Partially delivered', 'Order progress'],
  ar: ['الطلبات', 'تفاصيل الطلب', 'تاريخ الطلب', 'المبلغ الإجمالي', 'رمز تتبع الشحنة', 'المنتجات', 'عنوان التسليم', 'المستلم', 'رقم الجوال', 'الرمز البريدي', 'ملخص الطلب', 'سجل الطلب', 'بانتظار الدفع', 'تم رد المبلغ', 'تم التسليم جزئيًا', 'مراحل الطلب'],
  tr: ['Siparişler', 'Sipariş ayrıntıları', 'Sipariş tarihi', 'Toplam tutar', 'Gönderi takip kodu', 'Ürünler', 'Teslimat adresi', 'Alıcı', 'Cep telefonu', 'Posta kodu', 'Sipariş özeti', 'Sipariş geçmişi', 'Ödeme bekleniyor', 'İade edildi', 'Kısmen teslim edildi', 'Sipariş aşamaları'],
  de: ['Bestellungen', 'Bestelldetails', 'Bestelldatum', 'Gesamtbetrag', 'Sendungsverfolgungsnummer', 'Artikel', 'Lieferadresse', 'Empfänger', 'Mobilnummer', 'Postleitzahl', 'Bestellübersicht', 'Bestellverlauf', 'Zahlung ausstehend', 'Erstattet', 'Teilweise zugestellt', 'Bestellfortschritt'],
  fr: ['Commandes', 'Détails de la commande', 'Date de commande', 'Montant total', 'Code de suivi du colis', 'Articles', 'Adresse de livraison', 'Destinataire', 'Numéro de portable', 'Code postal', 'Récapitulatif de la commande', 'Historique de la commande', 'En attente de paiement', 'Remboursée', 'Partiellement livrée', 'Étapes de la commande'],
  es: ['Pedidos', 'Detalles del pedido', 'Fecha del pedido', 'Importe total', 'Código de seguimiento', 'Artículos', 'Dirección de entrega', 'Destinatario', 'Teléfono móvil', 'Código postal', 'Resumen del pedido', 'Historial del pedido', 'Pendiente de pago', 'Reembolsado', 'Entregado parcialmente', 'Progreso del pedido'],
  it: ['Ordini', 'Dettagli dell’ordine', 'Data dell’ordine', 'Importo totale', 'Codice di tracciamento', 'Articoli', 'Indirizzo di consegna', 'Destinatario', 'Cellulare', 'Codice postale', 'Riepilogo dell’ordine', 'Cronologia dell’ordine', 'In attesa di pagamento', 'Rimborsato', 'Consegnato parzialmente', 'Stato di avanzamento dell’ordine'],
  pt: ['Encomendas', 'Detalhes da encomenda', 'Data da encomenda', 'Montante total', 'Código de seguimento', 'Artigos', 'Morada de entrega', 'Destinatário', 'Telemóvel', 'Código postal', 'Resumo da encomenda', 'Histórico da encomenda', 'A aguardar pagamento', 'Reembolsada', 'Parcialmente entregue', 'Progresso da encomenda'],
  ru: ['Заказы', 'Детали заказа', 'Дата заказа', 'Итоговая сумма', 'Код отслеживания посылки', 'Товары', 'Адрес доставки', 'Получатель', 'Мобильный телефон', 'Почтовый индекс', 'Сводка заказа', 'История заказа', 'Ожидает оплаты', 'Возврат средств выполнен', 'Доставлен частично', 'Этапы заказа'],
  uk: ['Замовлення', 'Деталі замовлення', 'Дата замовлення', 'Загальна сума', 'Код відстеження посилки', 'Товари', 'Адреса доставки', 'Отримувач', 'Мобільний телефон', 'Поштовий індекс', 'Підсумок замовлення', 'Історія замовлення', 'Очікує оплати', 'Кошти повернено', 'Доставлено частково', 'Етапи замовлення'],
  nl: ['Bestellingen', 'Bestelgegevens', 'Besteldatum', 'Totaalbedrag', 'Volgcode van de zending', 'Artikelen', 'Bezorgadres', 'Ontvanger', 'Mobiel nummer', 'Postcode', 'Besteloverzicht', 'Bestelgeschiedenis', 'In afwachting van betaling', 'Terugbetaald', 'Gedeeltelijk bezorgd', 'Bestelvoortgang'],
  sv: ['Beställningar', 'Beställningsuppgifter', 'Beställningsdatum', 'Totalbelopp', 'Paketets spårningskod', 'Artiklar', 'Leveransadress', 'Mottagare', 'Mobilnummer', 'Postnummer', 'Beställningsöversikt', 'Beställningshistorik', 'Väntar på betalning', 'Återbetald', 'Delvis levererad', 'Beställningsförlopp'],
  pl: ['Zamówienia', 'Szczegóły zamówienia', 'Data zamówienia', 'Łączna kwota', 'Kod śledzenia przesyłki', 'Produkty', 'Adres dostawy', 'Odbiorca', 'Numer telefonu komórkowego', 'Kod pocztowy', 'Podsumowanie zamówienia', 'Historia zamówienia', 'Oczekuje na płatność', 'Zwrócono środki', 'Częściowo dostarczono', 'Etapy realizacji'],
  hi: ['ऑर्डर', 'ऑर्डर का विवरण', 'ऑर्डर की तारीख', 'कुल राशि', 'शिपमेंट ट्रैकिंग कोड', 'सामान', 'डिलीवरी का पता', 'प्राप्तकर्ता', 'मोबाइल नंबर', 'पिन कोड', 'ऑर्डर का सारांश', 'ऑर्डर का इतिहास', 'भुगतान की प्रतीक्षा है', 'राशि वापस की गई', 'आंशिक रूप से डिलीवर किया गया', 'ऑर्डर की प्रगति'],
  ur: ['آرڈرز', 'آرڈر کی تفصیلات', 'آرڈر کی تاریخ', 'کل رقم', 'پارسل کا ٹریکنگ کوڈ', 'اشیا', 'ترسیل کا پتہ', 'وصول کنندہ', 'موبائل نمبر', 'پوسٹل کوڈ', 'آرڈر کا خلاصہ', 'آرڈر کی سابقہ حالتیں', 'ادائیگی کا انتظار ہے', 'رقم واپس کر دی گئی', 'جزوی طور پر پہنچا دیا گیا', 'آرڈر کے مراحل'],
  bn: ['অর্ডার', 'অর্ডারের বিস্তারিত', 'অর্ডারের তারিখ', 'মোট মূল্য', 'চালান ট্র্যাকিং কোড', 'পণ্য', 'ডেলিভারির ঠিকানা', 'প্রাপক', 'মোবাইল নম্বর', 'পোস্টাল কোড', 'অর্ডারের সারাংশ', 'অর্ডারের ইতিহাস', 'পেমেন্টের অপেক্ষায়', 'টাকা ফেরত দেওয়া হয়েছে', 'আংশিক ডেলিভারি হয়েছে', 'অর্ডারের অগ্রগতি'],
  ja: ['注文', '注文の詳細', '注文日', '合計金額', '配送追跡番号', '商品', '配送先住所', '受取人', '携帯電話番号', '郵便番号', '注文概要', '注文履歴', '支払い待ち', '返金済み', '一部配達済み', '注文の進捗'],
  ko: ['주문', '주문 상세 정보', '주문일', '총금액', '배송 추적 번호', '상품', '배송 주소', '받는 사람', '휴대전화 번호', '우편번호', '주문 요약', '주문 이력', '결제 대기 중', '환불 완료', '일부 배송 완료', '주문 진행 상황'],
  'zh-cn': ['订单', '订单详情', '下单日期', '总金额', '物流追踪号', '商品', '收货地址', '收件人', '手机号码', '邮政编码', '订单摘要', '订单历史', '等待付款', '已退款', '部分已送达', '订单进度'],
  'zh-tw': ['訂單', '訂單詳情', '下單日期', '總金額', '物流追蹤號碼', '商品', '收件地址', '收件人', '手機號碼', '郵遞區號', '訂單摘要', '訂單記錄', '等待付款', '已退款', '部分已送達', '訂單進度'],
  az: ['Sifarişlər', 'Sifariş təfərrüatları', 'Sifariş tarixi', 'Ümumi məbləğ', 'Göndərişin izləmə kodu', 'Məhsullar', 'Çatdırılma ünvanı', 'Alıcı', 'Mobil nömrə', 'Poçt indeksi', 'Sifariş xülasəsi', 'Sifariş tarixçəsi', 'Ödəniş gözlənilir', 'Ödəniş qaytarıldı', 'Qismən çatdırılıb', 'Sifarişin mərhələləri'],
  id: ['Pesanan', 'Detail pesanan', 'Tanggal pemesanan', 'Jumlah total', 'Kode pelacakan pengiriman', 'Barang', 'Alamat pengiriman', 'Penerima', 'Nomor ponsel', 'Kode pos', 'Ringkasan pesanan', 'Riwayat pesanan', 'Menunggu pembayaran', 'Dana dikembalikan', 'Terkirim sebagian', 'Progres pesanan'],
  he: ['הזמנות', 'פרטי ההזמנה', 'תאריך ההזמנה', 'סכום כולל', 'קוד מעקב למשלוח', 'פריטים', 'כתובת למשלוח', 'מקבל המשלוח', 'מספר טלפון נייד', 'מיקוד', 'סיכום הזמנה', 'היסטוריית ההזמנה', 'ממתינה לתשלום', 'הוחזר התשלום', 'נמסרה חלקית', 'התקדמות ההזמנה'],
  ckb: ['داواکارییەکان', 'وردەکاریی داواکاری', 'بەرواری داواکاری', 'کۆی بڕ', 'کۆدی بەدواداچوونی بار', 'بەرهەمەکان', 'ناونیشانی گەیاندن', 'وەرگر', 'ژمارەی مۆبایل', 'کۆدی پۆستی', 'پوختەی داواکاری', 'مێژووی داواکاری', 'چاوەڕوانی پارەدان', 'پارە گەڕێنرایەوە', 'بەشێکی گەیەندرا', 'قۆناغەکانی داواکاری'],
  ps: ['فرمایشونه', 'د فرمایش جزییات', 'د فرمایش نېټه', 'ټوله اندازه', 'د لېږد د تعقیب کوډ', 'توکي', 'د سپارلو پته', 'ترلاسه کوونکی', 'د موبایل شمېره', 'پوستي کوډ', 'د فرمایش لنډیز', 'د فرمایش تاریخچه', 'د تادیې په تمه', 'پیسې بېرته ورکړل شوې', 'یوه برخه سپارل شوې', 'د فرمایش پړاوونه'],
}

export function customerOrderCopy(locale: 'fa' | TranslationLocale): Copy {
  return Object.fromEntries(keys.map((key, index) => [key, rows[locale][index]])) as Copy
}

const statusIndex = { PROCESSING: 10, PACKED: 11, SHIPPED: 12, DELIVERED: 13, CANCELLED: 14, RETURNED: 15 } as const
const received: Record<TranslationLocale, string> = {
  en: 'Order received', ar: 'تم استلام الطلب', tr: 'Sipariş alındı', de: 'Bestellung eingegangen', fr: 'Commande reçue',
  es: 'Pedido recibido', it: 'Ordine ricevuto', pt: 'Encomenda recebida', ru: 'Заказ получен', uk: 'Замовлення отримано',
  nl: 'Bestelling ontvangen', sv: 'Beställning mottagen', pl: 'Zamówienie przyjęte', hi: 'ऑर्डर प्राप्त हुआ',
  ur: 'آرڈر موصول ہو گیا', bn: 'অর্ডার পাওয়া গেছে', ja: '注文受付済み', ko: '주문 접수 완료',
  'zh-cn': '订单已接收', 'zh-tw': '已收到訂單', az: 'Sifariş alındı', id: 'Pesanan diterima', he: 'ההזמנה התקבלה',
  ckb: 'داواکاری وەرگیرا', ps: 'فرمایش ترلاسه شو',
}

export function customerFulfilmentCopy(locale: 'fa' | TranslationLocale, status: FulfilmentStatus) {
  if (locale === 'fa') return FULFILMENT_LABEL[status]
  return status === 'PENDING' ? received[locale] : storeStatusTranslations[locale][statusIndex[status]]
}
