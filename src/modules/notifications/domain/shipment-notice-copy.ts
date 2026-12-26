import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'

export const shipmentNotice = {
  kind: 'SHIPMENT_TRACKING',
  pathPattern: '^/dashboard/orders/[1-9][0-9]{0,9}$',
  shared: ['بارنامهٔ ارسال مشترک صادر شد', 'رهگیری مشترک در صفحهٔ سفارش‌ها در دسترس است.'],
  declined: ['درخواست ارسال مشترک رد شد', 'فروشگاه درخواست ارسال مشترک را رد کرد.'],
  ready: ['اطلاعات رهگیری سفارش شما ثبت شد', 'شرکت حمل و کد رهگیری هر بسته در صفحه سفارش شما در دسترس است.'],
  updated: ['رهگیری یکی از بسته‌های سفارش ثبت شد', 'وضعیت و کد رهگیری بسته‌ها در صفحه سفارش شما در دسترس است.'],
  failed: ['تحویل یکی از بسته‌ها ناموفق بود', 'جزئیات را در بخش پیگیری بسته‌های سفارش ببینید.'],
  redelivery: ['زمان برآورد مراجعهٔ دوباره ثبت شد', 'جزئیات را در بخش پیگیری بسته‌های سفارش ببینید.'],
} as const

type AdditionalLanguage = Exclude<TranslationLocale, 'en'>
type Copy = readonly [sharedTitle: string, sharedBody: string, readyTitle: string, readyBody: string,
  updatedTitle: string, updatedBody: string, failedTitle: string, redeliveryTitle: string, detailBody: string]

const copies: Record<AdditionalLanguage, Copy> = {
  ar: ['تم إصدار بوليصة الشحن المشترك', 'التتبع المشترك متاح في صفحة الطلبات.', 'تم تسجيل معلومات تتبع طلبك', 'شركة الشحن ورقم تتبع كل طرد متاحان في صفحة طلبك.', 'تم تحديث تتبع أحد طرود الطلب', 'حالة الطرود وأرقام تتبعها متاحة في صفحة طلبك.', 'تعذر تسليم أحد الطرود', 'تم تسجيل الموعد المتوقع لمحاولة التسليم مجددًا', 'اطلع على التفاصيل في قسم تتبع طرود الطلب.'],
  tr: ['Birleştirilmiş gönderi belgesi hazır', 'Ortak takip, siparişler sayfanızda kullanılabilir.', 'Siparişinizin takip bilgileri kaydedildi', 'Her paketin taşıyıcısı ve takip numarası sipariş sayfanızda bulunuyor.', 'Siparişinizdeki bir paketin takibi güncellendi', 'Paket durumları ve takip numaraları sipariş sayfanızda bulunuyor.', 'Bir paket teslim edilemedi', 'Tahmini yeniden teslimat tarihi kaydedildi', 'Ayrıntıları siparişin paket takip bölümünde inceleyin.'],
  de: ['Frachtbrief für die Sammelsendung ausgestellt', 'Die gemeinsame Sendungsverfolgung ist auf Ihrer Bestellseite verfügbar.', 'Sendungsverfolgung Ihrer Bestellung erfasst', 'Versanddienstleister und Sendungsnummer jedes Pakets stehen auf Ihrer Bestellseite.', 'Sendungsverfolgung eines Pakets aktualisiert', 'Paketstatus und Sendungsnummern stehen auf Ihrer Bestellseite.', 'Die Zustellung eines Pakets ist fehlgeschlagen', 'Voraussichtlicher erneuter Zustelltermin erfasst', 'Details finden Sie in der Paketverfolgung Ihrer Bestellung.'],
  fr: ['Le bordereau d’expédition groupée a été émis', 'Le suivi commun est disponible sur la page de vos commandes.', 'Les informations de suivi de votre commande ont été enregistrées', 'Le transporteur et le numéro de suivi de chaque colis figurent sur votre commande.', 'Le suivi d’un colis de la commande a été mis à jour', 'Le statut et les numéros de suivi des colis figurent sur votre commande.', 'La livraison d’un colis a échoué', 'La date estimée de nouvelle livraison a été enregistrée', 'Consultez les détails dans la rubrique de suivi des colis de votre commande.'],
  es: ['Se emitió la carta de porte del envío combinado', 'El seguimiento conjunto está disponible en la página de pedidos.', 'Se registró el seguimiento de tu pedido', 'El transportista y el número de seguimiento de cada paquete están disponibles en tu pedido.', 'Se actualizó el seguimiento de un paquete del pedido', 'El estado y los números de seguimiento de los paquetes están disponibles en tu pedido.', 'No se pudo entregar uno de los paquetes', 'Se registró la fecha estimada de un nuevo intento de entrega', 'Consulta los detalles en la sección de seguimiento de paquetes del pedido.'],
  it: ['Lettera di vettura della spedizione congiunta emessa', 'Il tracciamento congiunto è disponibile nella pagina degli ordini.', 'Informazioni di tracciamento del tuo ordine registrate', 'Il corriere e il codice di tracciamento di ogni pacco sono disponibili nella pagina dell’ordine.', 'Tracciamento di un pacco aggiornato', 'Lo stato e i codici di tracciamento dei pacchi sono disponibili nella pagina dell’ordine.', 'La consegna di un pacco non è riuscita', 'Data stimata del nuovo tentativo di consegna registrata', 'Consulta i dettagli nella sezione di tracciamento dei pacchi dell’ordine.'],
  pt: ['Documento do envio conjunto emitido', 'O rastreamento conjunto está disponível na página de pedidos.', 'Informações de rastreamento do seu pedido registradas', 'A transportadora e o código de rastreamento de cada pacote estão disponíveis na página do pedido.', 'Rastreamento de um pacote atualizado', 'O estado e os códigos de rastreamento dos pacotes estão disponíveis na página do pedido.', 'A entrega de um pacote não foi concluída', 'Data estimada de nova tentativa de entrega registrada', 'Consulte os detalhes na seção de rastreamento de pacotes do pedido.'],
  ru: ['Оформлена накладная на объединённую отправку', 'Общее отслеживание доступно на странице заказов.', 'Данные отслеживания вашего заказа сохранены', 'Перевозчик и номер отслеживания каждой посылки указаны на странице заказа.', 'Отслеживание одной из посылок обновлено', 'Статус и номера отслеживания посылок указаны на странице заказа.', 'Не удалось доставить одну из посылок', 'Записана предполагаемая дата повторной доставки', 'Подробности доступны в разделе отслеживания посылок заказа.'],
  uk: ['Оформлено накладну на об’єднане відправлення', 'Спільне відстеження доступне на сторінці замовлень.', 'Дані відстеження вашого замовлення збережено', 'Перевізник і номер відстеження кожної посилки вказані на сторінці замовлення.', 'Відстеження однієї з посилок оновлено', 'Статус і номери відстеження посилок вказані на сторінці замовлення.', 'Не вдалося доставити одну з посилок', 'Записано орієнтовну дату повторної доставки', 'Перегляньте подробиці в розділі відстеження посилок замовлення.'],
  nl: ['Vrachtbrief voor gecombineerde verzending uitgegeven', 'Gezamenlijke tracking is beschikbaar op uw bestelpagina.', 'Trackinggegevens van uw bestelling vastgelegd', 'De vervoerder en het trackingnummer van elk pakket staan op uw bestelpagina.', 'Tracking van een pakket bijgewerkt', 'De status en trackingnummers van de pakketten staan op uw bestelpagina.', 'Bezorging van een pakket is mislukt', 'Geschatte datum voor een nieuwe bezorgpoging vastgelegd', 'Bekijk de details bij de pakkettracking van uw bestelling.'],
  sv: ['Fraktsedel för samordnad leverans utfärdad', 'Gemensam spårning finns på din beställningssida.', 'Spårningsuppgifter för din beställning registrerade', 'Transportör och spårningsnummer för varje paket finns på beställningssidan.', 'Spårningen av ett paket har uppdaterats', 'Paketstatus och spårningsnummer finns på beställningssidan.', 'Leveransen av ett paket misslyckades', 'Beräknat datum för nytt leveransförsök registrerat', 'Se detaljer i beställningens paketspårning.'],
  pl: ['Wystawiono list przewozowy przesyłki łączonej', 'Wspólne śledzenie jest dostępne na stronie zamówień.', 'Zarejestrowano dane śledzenia zamówienia', 'Przewoźnik i numer śledzenia każdej paczki są dostępne na stronie zamówienia.', 'Zaktualizowano śledzenie jednej z paczek', 'Status i numery śledzenia paczek są dostępne na stronie zamówienia.', 'Nie udało się doręczyć jednej z paczek', 'Zarejestrowano przewidywany termin ponownego doręczenia', 'Szczegóły znajdziesz w sekcji śledzenia paczek zamówienia.'],
  hi: ['संयुक्त शिपमेंट की वेबिल जारी हुई', 'साझा ट्रैकिंग आपके ऑर्डर पृष्ठ पर उपलब्ध है।', 'आपके ऑर्डर की ट्रैकिंग जानकारी दर्ज हुई', 'हर पैकेज का वाहक और ट्रैकिंग नंबर आपके ऑर्डर पृष्ठ पर उपलब्ध हैं।', 'ऑर्डर के एक पैकेज की ट्रैकिंग अपडेट हुई', 'पैकेज की स्थिति और ट्रैकिंग नंबर आपके ऑर्डर पृष्ठ पर उपलब्ध हैं।', 'एक पैकेज की डिलीवरी असफल रही', 'दोबारा डिलीवरी की अनुमानित तारीख दर्ज हुई', 'विवरण ऑर्डर के पैकेज ट्रैकिंग अनुभाग में देखें।'],
  ur: ['مشترکہ ترسیل کی رسید جاری ہو گئی', 'مشترکہ ٹریکنگ آپ کے آرڈرز کے صفحے پر دستیاب ہے۔', 'آپ کے آرڈر کی ٹریکنگ معلومات درج ہو گئیں', 'ہر پیکج کا کیریئر اور ٹریکنگ نمبر آرڈر کے صفحے پر دستیاب ہیں۔', 'آرڈر کے ایک پیکج کی ٹریکنگ اپ ڈیٹ ہوئی', 'پیکجوں کی حالت اور ٹریکنگ نمبر آرڈر کے صفحے پر دستیاب ہیں۔', 'ایک پیکج کی ترسیل ناکام رہی', 'دوبارہ ترسیل کی متوقع تاریخ درج ہو گئی', 'تفصیلات آرڈر کے پیکج ٹریکنگ حصے میں دیکھیں۔'],
  bn: ['যৌথ চালানের পরিবহনপত্র জারি হয়েছে', 'যৌথ ট্র্যাকিং আপনার অর্ডার পৃষ্ঠায় উপলভ্য।', 'আপনার অর্ডারের ট্র্যাকিং তথ্য নিবন্ধিত হয়েছে', 'প্রতিটি প্যাকেজের পরিবহনকারী ও ট্র্যাকিং নম্বর অর্ডার পৃষ্ঠায় উপলভ্য।', 'অর্ডারের একটি প্যাকেজের ট্র্যাকিং হালনাগাদ হয়েছে', 'প্যাকেজের অবস্থা ও ট্র্যাকিং নম্বর অর্ডার পৃষ্ঠায় উপলভ্য।', 'একটি প্যাকেজ পৌঁছে দেওয়া যায়নি', 'পুনরায় পৌঁছে দেওয়ার আনুমানিক তারিখ নিবন্ধিত হয়েছে', 'অর্ডারের প্যাকেজ ট্র্যাকিং বিভাগে বিস্তারিত দেখুন।'],
  ja: ['まとめ配送の送り状が発行されました', '注文一覧ページでまとめ配送を追跡できます。', '注文の追跡情報が登録されました', '注文ページで各荷物の配送業者と追跡番号を確認できます。', '注文内の荷物の追跡情報が更新されました', '注文ページで荷物の配送状況と追跡番号を確認できます。', '荷物の配達ができませんでした', '再配達の予定日が登録されました', '注文の荷物追跡欄で詳細をご確認ください。'],
  ko: ['합배송 운송장이 발행되었습니다', '주문 페이지에서 합배송을 조회할 수 있습니다.', '주문 배송 추적 정보가 등록되었습니다', '주문 페이지에서 각 소포의 운송사와 운송장 번호를 확인할 수 있습니다.', '주문에 포함된 소포의 배송 추적 정보가 업데이트되었습니다', '주문 페이지에서 소포 상태와 운송장 번호를 확인할 수 있습니다.', '소포 하나를 배송하지 못했습니다', '예상 재배송일이 등록되었습니다', '자세한 내용은 주문의 소포 추적 항목에서 확인하세요.'],
  'zh-cn': ['合并发货的运单已签发', '您可在订单页面查看合并物流跟踪信息。', '您的订单物流跟踪信息已登记', '您可在订单页面查看每个包裹的承运商和运单号。', '订单中一个包裹的跟踪信息已更新', '您可在订单页面查看包裹状态和运单号。', '一个包裹未能送达', '预计再次配送日期已登记', '请在订单的包裹跟踪部分查看详情。'],
  'zh-tw': ['合併出貨的運單已簽發', '您可在訂單頁面查看合併物流追蹤資訊。', '您的訂單物流追蹤資訊已登記', '您可在訂單頁面查看每個包裹的承運商和運單號碼。', '訂單中一個包裹的追蹤資訊已更新', '您可在訂單頁面查看包裹狀態和運單號碼。', '一個包裹未能送達', '預計再次配送日期已登記', '請在訂單的包裹追蹤部分查看詳情。'],
  az: ['Birləşdirilmiş göndərişin qaiməsi verildi', 'Birgə izləmə sifarişlər səhifənizdə mövcuddur.', 'Sifarişinizin izləmə məlumatları qeydə alındı', 'Hər bağlamanın daşıyıcısı və izləmə nömrəsi sifariş səhifənizdə mövcuddur.', 'Sifarişdəki bir bağlamanın izlənməsi yeniləndi', 'Bağlamaların vəziyyəti və izləmə nömrələri sifariş səhifənizdə mövcuddur.', 'Bir bağlamanın çatdırılması mümkün olmadı', 'Təxmini təkrar çatdırılma tarixi qeydə alındı', 'Ətraflı məlumat üçün sifarişin bağlama izləmə bölməsinə baxın.'],
  id: ['Surat kiriman gabungan telah diterbitkan', 'Pelacakan bersama tersedia di halaman pesanan Anda.', 'Informasi pelacakan pesanan Anda telah dicatat', 'Kurir dan nomor pelacakan setiap paket tersedia di halaman pesanan Anda.', 'Pelacakan salah satu paket pesanan diperbarui', 'Status paket dan nomor pelacakan tersedia di halaman pesanan Anda.', 'Pengantaran salah satu paket gagal', 'Perkiraan tanggal pengantaran ulang telah dicatat', 'Lihat detail di bagian pelacakan paket pesanan.'],
  he: ['הונפק שטר מטען למשלוח משולב', 'מעקב המשלוח המשותף זמין בדף ההזמנות שלך.', 'פרטי המעקב אחר ההזמנה שלך נרשמו', 'חברת השילוח ומספר המעקב של כל חבילה זמינים בדף ההזמנה.', 'המעקב אחר אחת מחבילות ההזמנה עודכן', 'מצב החבילות ומספרי המעקב זמינים בדף ההזמנה.', 'מסירת אחת החבילות נכשלה', 'נרשם מועד משוער לניסיון מסירה נוסף', 'הפרטים מופיעים בסעיף מעקב החבילות של ההזמנה.'],
  ckb: ['بەڵگەنامەی گواستنەوەی هاوبەش دەرچوو', 'بەدواداچوونی هاوبەش لە پەڕەی داواکارییەکانت بەردەستە.', 'زانیاری بەدواداچوونی داواکارییەکەت تۆمار کرا', 'گواستەر و ژمارەی بەدواداچوونی هەر پاکەتێک لە پەڕەی داواکارییەکەت بەردەستە.', 'بەدواداچوونی یەکێک لە پاکەتەکان نوێ کرایەوە', 'دۆخ و ژمارەکانی بەدواداچوونی پاکەتەکان لە پەڕەی داواکارییەکەت بەردەستن.', 'گەیاندنی یەکێک لە پاکەتەکان سەرکەوتوو نەبوو', 'بەرواری خەمڵێنراوی گەیاندنەوە تۆمار کرا', 'وردەکارییەکان لە بەشی بەدواداچوونی پاکەتەکانی داواکاری ببینە.'],
  ps: ['د ګډ لېږد بارپاڼه صادره شوه', 'ګډ تعقیب ستاسو د فرمایشونو په پاڼه کې شته.', 'ستاسو د فرمایش د تعقیب معلومات ثبت شول', 'د هرې بستې لېږدوونکی او د تعقیب شمېره د فرمایش په پاڼه کې شته.', 'د فرمایش د یوې بستې تعقیب تازه شو', 'د بستیو حالت او د تعقیب شمېرې د فرمایش په پاڼه کې شته.', 'د یوې بستې سپارل ناکام شول', 'د بیا سپارلو اټکلي نېټه ثبت شوه', 'جزییات د فرمایش د بستیو د تعقیب په برخه کې وګورئ.'],
}

const orderPath = new RegExp(shipmentNotice.pathPattern)
const declinedCopy: Record<AdditionalLanguage, readonly [title: string, body: string]> = {
  ar: ['رُفض طلب الشحن المشترك', 'رفض المتجر طلب شحن هذه الطلبات معًا.'],
  tr: ['Birleşik gönderi talebi reddedildi', 'Mağaza bu siparişleri birlikte gönderme talebinizi reddetti.'],
  de: ['Gemeinsamer Versand abgelehnt', 'Der Shop hat Ihre Anfrage abgelehnt, diese Bestellungen gemeinsam zu versenden.'],
  fr: ['Demande d’envoi groupé refusée', 'La boutique a refusé votre demande d’expédier ces commandes ensemble.'],
  es: ['Solicitud de envío conjunto rechazada', 'La tienda rechazó tu solicitud de enviar juntos estos pedidos.'],
  it: ['Richiesta di spedizione congiunta rifiutata', 'Il negozio ha rifiutato la richiesta di spedire insieme questi ordini.'],
  pt: ['Solicitação de envio conjunto recusada', 'A loja recusou a solicitação de enviar esses pedidos juntos.'],
  ru: ['Заявка на общую отправку отклонена', 'Магазин отклонил вашу заявку на отправку этих заказов вместе.'],
  uk: ['Заявку на спільне відправлення відхилено', 'Магазин відхилив вашу заявку на відправлення цих замовлень разом.'],
  nl: ['Verzoek voor gezamenlijke verzending afgewezen', 'De winkel heeft je verzoek om deze bestellingen samen te verzenden afgewezen.'],
  sv: ['Begäran om gemensam leverans avslagen', 'Butiken avslog din begäran om att skicka de här beställningarna tillsammans.'],
  pl: ['Zgłoszenie wspólnej wysyłki odrzucone', 'Sklep odrzucił zgłoszenie dotyczące wspólnej wysyłki tych zamówień.'],
  hi: ['संयुक्त शिपमेंट का अनुरोध अस्वीकार हुआ', 'स्टोर ने इन ऑर्डरों को एक साथ भेजने का अनुरोध अस्वीकार कर दिया।'],
  ur: ['مشترکہ ترسیل کی درخواست مسترد', 'دکان نے یہ آرڈرز ایک ساتھ بھیجنے کی درخواست مسترد کر دی۔'],
  bn: ['সম্মিলিত চালানের অনুরোধ প্রত্যাখ্যাত', 'দোকান এই অর্ডারগুলো একসঙ্গে পাঠানোর অনুরোধ প্রত্যাখ্যান করেছে।'],
  ja: ['まとめ発送のリクエストが却下されました', 'ショップがこれらの注文をまとめて発送するリクエストを却下しました。'],
  ko: ['묶음 배송 요청이 거절되었습니다', '스토어가 이 주문들을 함께 배송해 달라는 요청을 거절했습니다.'],
  'zh-cn': ['合并发货申请已被拒绝', '店铺拒绝了将这些订单一起发货的申请。'],
  'zh-tw': ['合併出貨申請已遭拒絕', '商店拒絕了將這些訂單一起出貨的申請。'],
  az: ['Birləşdirilmiş göndəriş sorğusu rədd edildi', 'Mağaza bu sifarişləri birlikdə göndərmək sorğunuzu rədd etdi.'],
  id: ['Permintaan pengiriman gabungan ditolak', 'Toko menolak permintaan untuk mengirim pesanan ini bersama-sama.'],
  he: ['הבקשה למשלוח מאוחד נדחתה', 'החנות דחתה את בקשתכם לשלוח את ההזמנות האלה יחד.'],
  ckb: ['داواکاریی ناردنی هاوبەش ڕەت کرایەوە', 'فرۆشگا داواکاریی ناردنی ئەم داواکارییانەی بەیەکەوە ڕەت کردەوە.'],
  ps: ['د ګډ لېږد غوښتنه رد شوه', 'پلورنځي د دغو سپارښتنو د یوځای لېږلو غوښتنه رد کړه.'],
}
const same = (notice: { titleFa: string; bodyFa: string }, pair: readonly [string, string]) =>
  notice.titleFa === pair[0] && notice.bodyFa === pair[1]

export function shipmentNoticeCopy(notice: { kind: string; href: string; titleFa: string; bodyFa: string }, locale: AdditionalLanguage) {
  if (notice.kind !== shipmentNotice.kind || orderPath.exec(notice.href)?.[0] !== notice.href) return undefined
  const copy = copies[locale], lang = languageTag(locale)
  if (same(notice, shipmentNotice.shared)) return { title: copy[0], body: copy[1], lang }
  if (same(notice, shipmentNotice.declined)) {
    const [title, body] = declinedCopy[locale]
    return { title, body, lang }
  }
  if (same(notice, shipmentNotice.ready)) return { title: copy[2], body: copy[3], lang }
  if (same(notice, shipmentNotice.updated)) return { title: copy[4], body: copy[5], lang }
  if (same(notice, shipmentNotice.failed)) return { title: copy[6], body: copy[8], lang }
  if (same(notice, shipmentNotice.redelivery)) return { title: copy[7], body: copy[8], lang }
  return undefined
}
