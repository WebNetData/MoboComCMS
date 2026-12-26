import type { TranslationLocale } from '@/i18n/publication-languages'

const keys = [
  'title', 'loadError', 'submitError', 'refresh', 'requestRecorded', 'requestWithdrawn',
  'pending', 'withdrawn', 'rejected', 'issued', 'order', 'currentOrder', 'withdraw',
  'chooseOrders', 'consent', 'submit',
] as const
type Copy = Record<(typeof keys)[number], string>
type TextRow<Fields> = { readonly [Index in keyof Fields]: string }
type Language = 'fa' | TranslationLocale

const rows: Record<Language, TextRow<typeof keys>> = {
  fa: [
    'ارسال مشترک سفارش‌ها', 'وضعیت ارسال مشترک دریافت نشد.', 'درخواست ذخیره نشد.', 'تازه‌سازی وضعیت', 'درخواست ارسال مشترک ثبت شد.', 'درخواست پس گرفته شد.',
    'در انتظار بررسی فروشگاه', 'پس گرفته شد', 'رد شد', 'بارنامهٔ مشترک صادر شد', 'سفارش {id}', 'همین سفارش ({id})', 'پس گرفتن درخواست',
    'سفارش‌های قابل ارسال با همین سفارش را انتخاب کنید',
    'سفارش‌ها پس از آماده‌شدن همگی با یک بارنامه ارسال می‌شوند و هزینهٔ پرداخت‌شدهٔ هر سفارش پابرجاست.', 'درخواست ارسال مشترک',
  ],
  en: [
    'Combine orders into one shipment', 'We could not load the combined shipment status.', 'We could not save the request.', 'Refresh status', 'Your combined shipment request was saved.', 'Your request was withdrawn.',
    'Awaiting store review', 'Withdrawn', 'Declined', 'Combined shipping label issued', 'Order {id}', 'This order ({id})', 'Withdraw request',
    'Choose the orders to ship with this one', 'Once all orders are ready, they will ship under one label. The shipping amount already paid for each order stays the same.', 'Request combined shipping',
  ],
  ar: [
    'جمع الطلبات في شحنة واحدة', 'تعذر تحميل حالة الشحنة المشتركة.', 'تعذر حفظ الطلب.', 'تحديث الحالة', 'تم حفظ طلب الشحن المشترك.', 'تم سحب الطلب.',
    'بانتظار مراجعة المتجر', 'مسحوب', 'مرفوض', 'صدرت بوليصة الشحن المشتركة', 'الطلب {id}', 'هذا الطلب ({id})', 'سحب الطلب',
    'اختر الطلبات التي ستُشحن مع هذا الطلب', 'تُشحن الطلبات ببوليصة واحدة عند جاهزيتها جميعًا. تبقى رسوم الشحن المدفوعة لكل طلب كما هي.', 'طلب شحن مشترك',
  ],
  tr: [
    'Siparişleri tek gönderide birleştir', 'Birleşik gönderinin durumu yüklenemedi.', 'Talep kaydedilemedi.', 'Durumu yenile', 'Birleşik gönderi talebiniz kaydedildi.', 'Talebiniz geri çekildi.',
    'Mağaza incelemesi bekleniyor', 'Geri çekildi', 'Reddedildi', 'Ortak kargo etiketi oluşturuldu', 'Sipariş {id}', 'Bu sipariş ({id})', 'Talebi geri çek',
    'Bu siparişle gönderilecek siparişleri seçin', 'Tüm siparişler hazır olduğunda tek bir etiketle gönderilir. Her sipariş için ödenen kargo tutarı aynı kalır.', 'Birleşik gönderi talep et',
  ],
  de: [
    'Bestellungen gemeinsam versenden', 'Der Status des gemeinsamen Versands konnte nicht geladen werden.', 'Die Anfrage konnte nicht gespeichert werden.', 'Status aktualisieren', 'Ihre Anfrage zum gemeinsamen Versand wurde gespeichert.', 'Ihre Anfrage wurde zurückgezogen.',
    'Wartet auf Prüfung durch den Shop', 'Zurückgezogen', 'Abgelehnt', 'Gemeinsames Versandetikett erstellt', 'Bestellung {id}', 'Diese Bestellung ({id})', 'Anfrage zurückziehen',
    'Wählen Sie die Bestellungen aus, die gemeinsam verschickt werden sollen', 'Sobald alle Bestellungen bereit sind, werden sie mit einem Versandetikett verschickt. Die bereits gezahlten Versandkosten pro Bestellung bleiben gleich.', 'Gemeinsamen Versand beantragen',
  ],
  fr: [
    'Regrouper des commandes en un seul envoi', 'Impossible de charger le statut de l’envoi groupé.', 'Impossible d’enregistrer la demande.', 'Actualiser le statut', 'Votre demande d’envoi groupé a été enregistrée.', 'Votre demande a été retirée.',
    'En attente de l’examen de la boutique', 'Retirée', 'Refusée', 'Étiquette d’envoi groupé émise', 'Commande {id}', 'Cette commande ({id})', 'Retirer la demande',
    'Choisissez les commandes à expédier avec celle-ci', 'Une fois toutes les commandes prêtes, elles seront expédiées sous une seule étiquette. Les frais déjà payés pour chaque commande restent inchangés.', 'Demander un envoi groupé',
  ],
  es: [
    'Combinar pedidos en un solo envío', 'No se pudo cargar el estado del envío conjunto.', 'No se pudo guardar la solicitud.', 'Actualizar estado', 'Se guardó tu solicitud de envío conjunto.', 'Retiraste la solicitud.',
    'En espera de revisión de la tienda', 'Retirada', 'Rechazada', 'Etiqueta de envío conjunto emitida', 'Pedido {id}', 'Este pedido ({id})', 'Retirar solicitud',
    'Elige los pedidos que se enviarán con este', 'Cuando todos estén listos, se enviarán con una sola etiqueta. El importe de envío ya pagado por cada pedido se mantiene.', 'Solicitar envío conjunto',
  ],
  it: [
    'Raggruppa gli ordini in una spedizione', 'Impossibile caricare lo stato della spedizione congiunta.', 'Impossibile salvare la richiesta.', 'Aggiorna stato', 'La richiesta di spedizione congiunta è stata salvata.', 'Hai ritirato la richiesta.',
    'In attesa di verifica da parte del negozio', 'Ritirata', 'Rifiutata', 'Etichetta di spedizione congiunta emessa', 'Ordine {id}', 'Questo ordine ({id})', 'Ritira richiesta',
    'Scegli quali ordini spedire insieme a questo', 'Quando tutti gli ordini saranno pronti, verranno spediti con un’unica etichetta. Le spese di spedizione già pagate per ogni ordine restano invariate.', 'Richiedi spedizione congiunta',
  ],
  pt: [
    'Combinar pedidos em um único envio', 'Não foi possível carregar o status do envio conjunto.', 'Não foi possível salvar a solicitação.', 'Atualizar status', 'Sua solicitação de envio conjunto foi salva.', 'Sua solicitação foi retirada.',
    'Aguardando análise da loja', 'Retirada', 'Recusada', 'Etiqueta de envio conjunto emitida', 'Pedido {id}', 'Este pedido ({id})', 'Retirar solicitação',
    'Selecione os pedidos a enviar junto com este', 'Quando todos estiverem prontos, serão enviados com uma única etiqueta. O frete já pago por cada pedido permanece igual.', 'Solicitar envio conjunto',
  ],
  ru: [
    'Объединить заказы в одну отправку', 'Не удалось загрузить статус общей отправки.', 'Не удалось сохранить заявку.', 'Обновить статус', 'Заявка на общую отправку сохранена.', 'Заявка отозвана.',
    'Ожидает рассмотрения магазином', 'Отозвана', 'Отклонена', 'Оформлена общая транспортная накладная', 'Заказ {id}', 'Этот заказ ({id})', 'Отозвать заявку',
    'Выберите заказы для отправки вместе с этим заказом', 'Когда все заказы будут готовы, их отправят по одной накладной. Уже оплаченная стоимость доставки каждого заказа не меняется.', 'Запросить общую отправку',
  ],
  uk: [
    'Об’єднати замовлення в одне відправлення', 'Не вдалося завантажити стан спільного відправлення.', 'Не вдалося зберегти заявку.', 'Оновити стан', 'Заявку на спільне відправлення збережено.', 'Заявку відкликано.',
    'Очікує на розгляд магазином', 'Відкликана', 'Відхилена', 'Оформлено спільну накладну', 'Замовлення {id}', 'Це замовлення ({id})', 'Відкликати заявку',
    'Виберіть замовлення для відправлення разом із цим', 'Коли всі замовлення будуть готові, їх надішлють за однією накладною. Уже сплачена вартість доставки кожного замовлення залишиться незмінною.', 'Запросити спільне відправлення',
  ],
  nl: [
    'Bestellingen samen verzenden', 'De status van de gezamenlijke verzending kon niet worden geladen.', 'Het verzoek kon niet worden opgeslagen.', 'Status vernieuwen', 'Je verzoek voor gezamenlijke verzending is opgeslagen.', 'Je verzoek is ingetrokken.',
    'Wacht op beoordeling door de winkel', 'Ingetrokken', 'Afgewezen', 'Gezamenlijk verzendlabel aangemaakt', 'Bestelling {id}', 'Deze bestelling ({id})', 'Verzoek intrekken',
    'Kies de bestellingen die met deze worden verzonden', 'Zodra alle bestellingen klaar zijn, worden ze met één label verzonden. De al betaalde verzendkosten per bestelling blijven gelijk.', 'Gezamenlijke verzending aanvragen',
  ],
  sv: [
    'Skicka beställningar tillsammans', 'Det gick inte att läsa in status för den gemensamma leveransen.', 'Det gick inte att spara begäran.', 'Uppdatera status', 'Din begäran om gemensam leverans har sparats.', 'Din begäran har dragits tillbaka.',
    'Väntar på butikens granskning', 'Tillbakadragen', 'Avslagen', 'Gemensam fraktsedel utfärdad', 'Beställning {id}', 'Den här beställningen ({id})', 'Dra tillbaka begäran',
    'Välj vilka beställningar som ska skickas med den här', 'När alla beställningar är klara skickas de med en gemensam fraktsedel. Fraktbeloppet som redan betalats för varje beställning ändras inte.', 'Begär gemensam leverans',
  ],
  pl: [
    'Połącz zamówienia w jedną przesyłkę', 'Nie udało się wczytać stanu wspólnej wysyłki.', 'Nie udało się zapisać zgłoszenia.', 'Odśwież stan', 'Zgłoszenie wspólnej wysyłki zostało zapisane.', 'Zgłoszenie zostało wycofane.',
    'Oczekuje na rozpatrzenie przez sklep', 'Wycofane', 'Odrzucone', 'Wystawiono wspólną etykietę wysyłkową', 'Zamówienie {id}', 'To zamówienie ({id})', 'Wycofaj zgłoszenie',
    'Wybierz zamówienia do wysłania razem z tym zamówieniem', 'Gdy wszystkie zamówienia będą gotowe, zostaną wysłane z jedną etykietą. Zapłacona opłata za wysyłkę każdego zamówienia nie zmieni się.', 'Zgłoś wspólną wysyłkę',
  ],
  hi: [
    'ऑर्डर एक साथ भेजें', 'संयुक्त शिपमेंट की स्थिति लोड नहीं हो सकी।', 'अनुरोध सहेजा नहीं जा सका।', 'स्थिति रीफ़्रेश करें', 'संयुक्त शिपमेंट का अनुरोध सहेज दिया गया है।', 'अनुरोध वापस ले लिया गया है।',
    'स्टोर की समीक्षा बाकी है', 'वापस लिया गया', 'अस्वीकृत', 'संयुक्त शिपिंग लेबल जारी हुआ', 'ऑर्डर {id}', 'यह ऑर्डर ({id})', 'अनुरोध वापस लें',
    'इस ऑर्डर के साथ भेजे जाने वाले ऑर्डर चुनें', 'सभी ऑर्डर तैयार होने पर उन्हें एक शिपिंग लेबल के तहत भेजा जाएगा। हर ऑर्डर के लिए पहले चुकाया गया शिपिंग शुल्क जस का तस रहेगा।', 'संयुक्त शिपमेंट का अनुरोध करें',
  ],
  ur: [
    'آرڈرز ایک ساتھ بھیجیں', 'مشترکہ ترسیل کی حالت لوڈ نہیں ہو سکی۔', 'درخواست محفوظ نہیں ہو سکی۔', 'حالت تازہ کریں', 'مشترکہ ترسیل کی درخواست محفوظ ہو گئی۔', 'درخواست واپس لے لی گئی۔',
    'دکان کے جائزے کا انتظار ہے', 'واپس لی گئی', 'مسترد', 'مشترکہ ترسیلی لیبل جاری ہو گیا', 'آرڈر {id}', 'یہ آرڈر ({id})', 'درخواست واپس لیں',
    'اس آرڈر کے ساتھ بھیجے جانے والے آرڈرز منتخب کریں', 'تمام آرڈرز تیار ہونے پر ایک ہی لیبل کے تحت بھیجے جائیں گے۔ ہر آرڈر کے لیے پہلے ادا کیا گیا ترسیلی خرچ برقرار رہے گا۔', 'مشترکہ ترسیل کی درخواست دیں',
  ],
  bn: [
    'অর্ডারগুলো একসঙ্গে পাঠান', 'সম্মিলিত চালানের অবস্থা লোড করা যায়নি।', 'অনুরোধ সংরক্ষণ করা যায়নি।', 'অবস্থা হালনাগাদ করুন', 'সম্মিলিত চালানের অনুরোধ সংরক্ষিত হয়েছে।', 'অনুরোধ প্রত্যাহার করা হয়েছে।',
    'দোকানের পর্যালোচনার অপেক্ষায়', 'প্রত্যাহার করা হয়েছে', 'প্রত্যাখ্যাত', 'সম্মিলিত চালানের লেবেল জারি হয়েছে', 'অর্ডার {id}', 'এই অর্ডার ({id})', 'অনুরোধ প্রত্যাহার করুন',
    'এই অর্ডারের সঙ্গে যেগুলো পাঠাতে চান সেগুলো বেছে নিন', 'সব অর্ডার তৈরি হলে একটি লেবেলে পাঠানো হবে। প্রতিটি অর্ডারের জন্য আগে দেওয়া চালান খরচ অপরিবর্তিত থাকবে।', 'সম্মিলিত চালানের অনুরোধ করুন',
  ],
  ja: [
    '注文をまとめて発送', 'まとめ発送の状況を読み込めませんでした。', 'リクエストを保存できませんでした。', '状況を更新', 'まとめ発送のリクエストを保存しました。', 'リクエストを取り下げました。',
    'ショップの確認待ち', '取り下げ済み', '却下済み', 'まとめ発送の送り状を発行済み', '注文 {id}', 'この注文（{id}）', 'リクエストを取り下げる',
    'この注文と一緒に発送する注文を選んでください', 'すべての注文の準備ができ次第、送り状を一つにまとめて発送します。各注文で支払い済みの送料は変わりません。', 'まとめ発送を依頼',
  ],
  ko: [
    '주문 묶음 배송', '묶음 배송 상태를 불러오지 못했습니다.', '요청을 저장하지 못했습니다.', '상태 새로 고침', '묶음 배송 요청을 저장했습니다.', '요청을 철회했습니다.',
    '스토어 검토 대기 중', '철회됨', '거절됨', '묶음 배송 운송장 발급됨', '주문 {id}', '이 주문({id})', '요청 철회',
    '이 주문과 함께 배송할 주문을 선택하세요', '모든 주문이 준비되면 운송장 하나로 함께 배송됩니다. 주문별로 이미 지급한 배송비는 그대로 유지됩니다.', '묶음 배송 요청',
  ],
  'zh-cn': [
    '合并订单发货', '无法加载合并发货状态。', '无法保存申请。', '刷新状态', '合并发货申请已保存。', '申请已撤回。',
    '等待店铺审核', '已撤回', '已拒绝', '已生成合并发货运单', '订单 {id}', '此订单（{id}）', '撤回申请',
    '选择要和此订单一起发货的订单', '所有订单备齐后将使用同一张运单发货，各订单已支付的运费保持不变。', '申请合并发货',
  ],
  'zh-tw': [
    '合併訂單出貨', '無法載入合併出貨狀態。', '無法儲存申請。', '重新整理狀態', '已儲存合併出貨申請。', '已撤回申請。',
    '等待商店審核', '已撤回', '已拒絕', '已建立合併出貨託運單', '訂單 {id}', '這筆訂單（{id}）', '撤回申請',
    '選擇要和這筆訂單一起出貨的訂單', '所有訂單備妥後將使用同一張託運單出貨，各筆訂單已支付的運費維持不變。', '申請合併出貨',
  ],
  az: [
    'Sifarişləri bir göndərişdə birləşdirin', 'Birləşdirilmiş göndərişin vəziyyəti yüklənmədi.', 'Sorğunu saxlamaq mümkün olmadı.', 'Vəziyyəti yenilə', 'Birləşdirilmiş göndəriş sorğunuz saxlanıldı.', 'Sorğunuz geri götürüldü.',
    'Mağazanın baxışı gözlənilir', 'Geri götürülüb', 'Rədd edilib', 'Ümumi göndəriş etiketi verilib', 'Sifariş {id}', 'Bu sifariş ({id})', 'Sorğunu geri götür',
    'Bu sifarişlə birlikdə göndəriləcək sifarişləri seçin', 'Bütün sifarişlər hazır olduqda bir etiketlə göndəriləcək. Hər sifariş üçün artıq ödənmiş çatdırılma haqqı dəyişmir.', 'Birləşdirilmiş göndəriş tələb et',
  ],
  id: [
    'Gabungkan pesanan dalam satu pengiriman', 'Status pengiriman gabungan tidak dapat dimuat.', 'Permintaan tidak dapat disimpan.', 'Perbarui status', 'Permintaan pengiriman gabungan telah disimpan.', 'Permintaan telah ditarik.',
    'Menunggu peninjauan toko', 'Ditarik', 'Ditolak', 'Label pengiriman gabungan diterbitkan', 'Pesanan {id}', 'Pesanan ini ({id})', 'Tarik permintaan',
    'Pilih pesanan yang akan dikirim bersama pesanan ini', 'Setelah semuanya siap, pesanan dikirim dengan satu label. Biaya pengiriman yang sudah dibayar untuk setiap pesanan tetap sama.', 'Ajukan pengiriman gabungan',
  ],
  he: [
    'לאחד הזמנות למשלוח אחד', 'לא ניתן לטעון את מצב המשלוח המאוחד.', 'לא ניתן לשמור את הבקשה.', 'רענון מצב', 'הבקשה למשלוח מאוחד נשמרה.', 'הבקשה נמשכה.',
    'ממתינה לבדיקת החנות', 'נמשכה', 'נדחתה', 'הופקה תווית למשלוח מאוחד', 'הזמנה {id}', 'הזמנה זו ({id})', 'משיכת הבקשה',
    'בחרו הזמנות שיישלחו עם ההזמנה הזו', 'כאשר כל ההזמנות יהיו מוכנות, הן יישלחו עם תווית אחת. דמי המשלוח שכבר שולמו עבור כל הזמנה יישארו ללא שינוי.', 'בקשת משלוח מאוחד',
  ],
  ckb: [
    'ناردنی داواکارییەکان بەیەکەوە', 'دۆخی ناردنی هاوبەش بار نەکرا.', 'داواکاری پاشەکەوت نەکرا.', 'نوێکردنەوەی دۆخ', 'داواکاریی ناردنی هاوبەش پاشەکەوت کرا.', 'داواکارییەکە پاشگەز کرایەوە.',
    'چاوەڕوانی پشکنینی فرۆشگا', 'پاشگەز کرایەوە', 'ڕەت کرایەوە', 'ناسنامەی ناردنی هاوبەش دەرچوو', 'داواکاری {id}', 'ئەم داواکارییە ({id})', 'پاشگەزبوونەوە لە داواکاری',
    'داواکارییەکان هەڵبژێرە کە لەگەڵ ئەمە دەنێردرێن', 'کاتێک هەموو داواکارییەکان ئامادەن، بە یەک ناسنامە دەنێردرێن. کرێی ناردنی پێشتر دراو بۆ هەر داواکارییەک وەک خۆی دەمێنێتەوە.', 'داوای ناردنی هاوبەش',
  ],
  ps: [
    'سپارښتنې یوځای ولېږئ', 'د ګډ لېږد حالت پورته نه شو.', 'غوښتنه ثبت نه شوه.', 'حالت تازه کړئ', 'د ګډ لېږد غوښتنه ثبت شوه.', 'غوښتنه بېرته واخیستل شوه.',
    'د پلورنځي کتنې ته په تمه', 'بېرته واخیستل شوه', 'رد شوه', 'د ګډ لېږد نښه جوړه شوه', 'سپارښتنه {id}', 'همدا سپارښتنه ({id})', 'غوښتنه بېرته واخلئ',
    'هغه سپارښتنې وټاکئ چې له دې سره یوځای لېږل کېږي', 'کله چې ټولې سپارښتنې چمتو شي، په یوه نښه به ولېږل شي. د هرې سپارښتنې مخکې ورکړل شوی د لېږد لګښت پر خپل حال پاتې کېږي.', 'د ګډ لېږد غوښتنه وکړئ',
  ],
}

export function consolidationCopy(locale: Language) {
  return Object.fromEntries(keys.map((key, index) => [key, rows[locale][index]])) as Copy
}

export function consolidationCopyCoverage(locales: readonly TranslationLocale[]) {
  return { total: keys.length, live: Object.fromEntries(locales.map(locale => [locale, rows[locale].filter(text => text.trim()).length])) }
}

const eventCopy = {
  SHIPMENT_CONSOLIDATION_REQUESTED: ['pending', 'درخواست ارسال مشترک برای بررسی فروشگاه ثبت شد.', 'requestRecorded'],
  SHIPMENT_CONSOLIDATION_WITHDRAWN: ['withdrawn', 'درخواست ارسال مشترک پس گرفته شد.', 'requestWithdrawn'],
  SHIPMENT_CONSOLIDATION_REJECTED: ['rejected', 'فروشگاه درخواست ارسال مشترک را رد کرد.', 'rejected'],
  SHIPMENT_CONSOLIDATED: ['issued', 'بارنامهٔ مشترک صادر شد.', 'issued'],
} as const

export function consolidationEventCopy(status: string, note: string, locale: TranslationLocale) {
  if (!Object.hasOwn(eventCopy, status)) return null
  const [label, originalNote, localizedNote] = eventCopy[status as keyof typeof eventCopy]
  const copy = consolidationCopy(locale)
  return { label: copy[label], note: originalNote === note ? copy[localizedNote] : null }
}
