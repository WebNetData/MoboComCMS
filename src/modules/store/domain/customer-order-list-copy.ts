import type { TranslationLocale } from '@/i18n/publication-languages'
import { customerFulfilmentCopy, customerOrderCopy } from './customer-order-copy'

const keys = ['shop', 'filter', 'current', 'action', 'empty', 'emptyAction', 'number', 'support'] as const
type Copy = Record<(typeof keys)[number], string>
type TextRow<Fields> = { readonly [Index in keyof Fields]: string }

const rows: Record<TranslationLocale, TextRow<typeof keys>> = {
  en: ['Continue shopping', 'Order status', 'Current', 'Action needed', 'There are no orders in this section.', 'No orders need your attention.', 'Order number', 'Get support for this order'],
  ar: ['متابعة التسوق', 'حالة الطلبات', 'الحالية', 'تتطلب إجراءً', 'لا توجد طلبات في هذا القسم.', 'لا توجد طلبات تتطلب إجراءً منك.', 'رقم الطلب', 'طلب المساعدة لهذا الطلب'],
  tr: ['Alışverişe devam et', 'Sipariş durumu', 'Güncel', 'İşlem gerekiyor', 'Bu bölümde sipariş yok.', 'İşlem yapmanız gereken sipariş yok.', 'Sipariş numarası', 'Bu sipariş için destek al'],
  de: ['Weiter einkaufen', 'Bestellstatus', 'Laufend', 'Handlungsbedarf', 'In diesem Bereich gibt es keine Bestellungen.', 'Keine Bestellung erfordert Ihre Aufmerksamkeit.', 'Bestellnummer', 'Hilfe zu dieser Bestellung'],
  fr: ['Continuer mes achats', 'Statut des commandes', 'En cours', 'Action requise', 'Aucune commande dans cette section.', 'Aucune commande ne demande votre attention.', 'Numéro de commande', 'Obtenir de l’aide pour cette commande'],
  es: ['Seguir comprando', 'Estado de los pedidos', 'En curso', 'Requiere atención', 'No hay pedidos en esta sección.', 'Ningún pedido requiere tu atención.', 'Número de pedido', 'Obtener ayuda con este pedido'],
  it: ['Continua gli acquisti', 'Stato degli ordini', 'In corso', 'Azione richiesta', 'Non ci sono ordini in questa sezione.', 'Nessun ordine richiede la tua attenzione.', 'Numero d’ordine', 'Ricevi assistenza per questo ordine'],
  pt: ['Continuar a comprar', 'Estado das encomendas', 'Em curso', 'Ação necessária', 'Não há encomendas nesta secção.', 'Nenhuma encomenda requer a sua atenção.', 'Número da encomenda', 'Obter ajuda para esta encomenda'],
  ru: ['Продолжить покупки', 'Статус заказов', 'Текущие', 'Требуется действие', 'В этом разделе нет заказов.', 'Нет заказов, требующих вашего внимания.', 'Номер заказа', 'Получить помощь по этому заказу'],
  uk: ['Продовжити покупки', 'Статус замовлень', 'Поточні', 'Потрібна дія', 'У цьому розділі немає замовлень.', 'Немає замовлень, що потребують вашої уваги.', 'Номер замовлення', 'Отримати допомогу з цим замовленням'],
  nl: ['Verder winkelen', 'Bestelstatus', 'Lopend', 'Actie nodig', 'Er zijn geen bestellingen in dit onderdeel.', 'Er zijn geen bestellingen die je aandacht vragen.', 'Bestelnummer', 'Hulp bij deze bestelling'],
  sv: ['Fortsätt handla', 'Beställningsstatus', 'Pågående', 'Åtgärd krävs', 'Det finns inga beställningar i det här avsnittet.', 'Inga beställningar kräver din åtgärd.', 'Beställningsnummer', 'Få hjälp med den här beställningen'],
  pl: ['Kontynuuj zakupy', 'Stan zamówień', 'W toku', 'Wymagane działanie', 'W tej sekcji nie ma zamówień.', 'Żadne zamówienie nie wymaga Twojej uwagi.', 'Numer zamówienia', 'Uzyskaj pomoc dotyczącą tego zamówienia'],
  hi: ['खरीदारी जारी रखें', 'ऑर्डर की स्थिति', 'जारी', 'कार्रवाई ज़रूरी', 'इस भाग में कोई ऑर्डर नहीं है।', 'किसी ऑर्डर पर आपकी कार्रवाई ज़रूरी नहीं है।', 'ऑर्डर संख्या', 'इस ऑर्डर के लिए सहायता पाएँ'],
  ur: ['خریداری جاری رکھیں', 'آرڈرز کی حالت', 'جاری', 'کارروائی درکار ہے', 'اس حصے میں کوئی آرڈر نہیں ہے۔', 'کسی آرڈر پر آپ کی توجہ درکار نہیں ہے۔', 'آرڈر نمبر', 'اس آرڈر کے لیے مدد حاصل کریں'],
  bn: ['কেনাকাটা চালিয়ে যান', 'অর্ডারের অবস্থা', 'চলতি', 'পদক্ষেপ প্রয়োজন', 'এই বিভাগে কোনো অর্ডার নেই।', 'কোনো অর্ডারে আপনার পদক্ষেপ প্রয়োজন নেই।', 'অর্ডার নম্বর', 'এই অর্ডারের জন্য সহায়তা নিন'],
  ja: ['買い物を続ける', '注文状況', '進行中', '対応が必要', 'このセクションに注文はありません。', '対応が必要な注文はありません。', '注文番号', 'この注文について問い合わせる'],
  ko: ['쇼핑 계속하기', '주문 상태', '진행 중', '조치 필요', '이 섹션에 주문이 없습니다.', '고객님의 조치가 필요한 주문이 없습니다.', '주문 번호', '이 주문에 대한 도움 받기'],
  'zh-cn': ['继续购物', '订单状态', '进行中', '需要处理', '此处没有订单。', '没有需要您处理的订单。', '订单编号', '获取此订单的帮助'],
  'zh-tw': ['繼續購物', '訂單狀態', '進行中', '需要處理', '此處沒有訂單。', '沒有需要您處理的訂單。', '訂單編號', '取得此訂單的協助'],
  az: ['Alış-verişə davam edin', 'Sifarişlərin statusu', 'Davam edən', 'Addım tələb olunur', 'Bu bölmədə sifariş yoxdur.', 'Diqqətinizi tələb edən sifariş yoxdur.', 'Sifariş nömrəsi', 'Bu sifariş üçün dəstək alın'],
  id: ['Lanjut belanja', 'Status pesanan', 'Sedang berlangsung', 'Perlu tindakan', 'Tidak ada pesanan di bagian ini.', 'Tidak ada pesanan yang perlu Anda tangani.', 'Nomor pesanan', 'Minta bantuan untuk pesanan ini'],
  he: ['המשך קניות', 'מצב ההזמנות', 'בטיפול', 'נדרשת פעולה', 'אין הזמנות בסעיף זה.', 'אין הזמנות הדורשות את תשומת הלב שלך.', 'מספר הזמנה', 'קבלת עזרה בהזמנה זו'],
  ckb: ['بەردەوام بە لە کڕین', 'دۆخی داواکارییەکان', 'جاری', 'پێویستی بە هەنگاوە', 'لەو بەشەدا هیچ داواکارییەک نییە.', 'هیچ داواکارییەک چاوەڕوانی کردەوەی تۆ نییە.', 'ژمارەی داواکاری', 'وەرگرتنی یارمەتی بۆ ئەم داواکارییە'],
  ps: ['پېرود ته دوام ورکړئ', 'د فرمایشونو حالت', 'روان', 'اقدام ته اړتیا لري', 'په دې برخه کې فرمایش نشته.', 'هېڅ فرمایش ستاسو اقدام ته اړتیا نه لري.', 'د فرمایش شمېره', 'د دې فرمایش لپاره مرسته ترلاسه کړئ'],
}

export function customerOrderListCopy(locale: TranslationLocale) {
  const copy = Object.fromEntries(keys.map((key, index) => [key, rows[locale][index]])) as Copy
  const order = customerOrderCopy(locale)
  return {
    ...copy,
    tabs: {
      current: copy.current,
      action: copy.action,
      unpaid: order.unpaid,
      delivered: customerFulfilmentCopy(locale, 'DELIVERED'),
      returned: customerFulfilmentCopy(locale, 'RETURNED'),
      cancelled: customerFulfilmentCopy(locale, 'CANCELLED'),
    },
  }
}
