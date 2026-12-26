import type { TranslationLocale } from '@/i18n/publication-languages'

const source = [
  'Recipient', 'Mobile', 'Postal code', 'Map', 'Location saved', 'Edit address', 'Add a new address',
  'We could not load your addresses. Try again.', 'Order review could not be loaded.', 'hour', 'hours', 'item', 'items',
  'Delivery {estimate}', 'Delivery times for {day}', '{percent}% fee',
  '. Your invoice will show the provider’s {percent}% fee before payment.',
  'Local', 'Within the province', 'Outside the province', 'kg', 'toman', 'Checkout',
] as const

type CopyValues<Keys extends readonly string[]> = { [Index in keyof Keys]: string }
const extra: Record<Exclude<TranslationLocale, 'en'>, CopyValues<typeof source>> = {
  ar: [
    'المستلم', 'الجوال', 'الرمز البريدي', 'الخريطة', 'تم حفظ الموقع', 'تعديل العنوان', 'إضافة عنوان جديد',
    'تعذر تحميل عناوينك. حاول مرة أخرى.', 'تعذر تحميل مراجعة الطلب.', 'ساعة', 'ساعات', 'عنصر', 'عناصر',
    'التوصيل {estimate}', 'مواعيد التوصيل ليوم {day}', 'رسوم {percent}٪',
    '. ستعرض الفاتورة رسوم مزود الدفع البالغة {percent}٪ قبل الدفع.',
    'داخل المدينة', 'داخل المحافظة', 'خارج المحافظة', 'كغ', 'تومان', 'إتمام الطلب',
  ],
  de: [
    'Empfänger', 'Mobilnummer', 'Postleitzahl', 'Karte', 'Standort gespeichert', 'Adresse bearbeiten', 'Neue Adresse hinzufügen',
    'Adressen konnten nicht geladen werden. Versuchen Sie es erneut.', 'Die Bestellübersicht konnte nicht geladen werden.', 'Stunde', 'Stunden', 'Artikel', 'Artikel',
    'Lieferung {estimate}', 'Lieferzeiten für {day}', '{percent} % Gebühr',
    '. Die Gebühr des Anbieters von {percent} % wird vor der Zahlung auf Ihrer Rechnung angezeigt.',
    'Innerhalb der Stadt', 'Innerhalb der Provinz', 'Außerhalb der Provinz', 'kg', 'Toman', 'Zur Kasse',
  ],
  es: [
    'Destinatario', 'Móvil', 'Código postal', 'Mapa', 'Ubicación guardada', 'Editar dirección', 'Añadir una dirección nueva',
    'No se pudieron cargar las direcciones. Inténtalo de nuevo.', 'No se pudo cargar la revisión del pedido.', 'hora', 'horas', 'artículo', 'artículos',
    'Entrega {estimate}', 'Horarios de entrega del {day}', '{percent} % de comisión',
    '. Antes del pago, tu factura mostrará la comisión del proveedor del {percent} %.',
    'Dentro de la ciudad', 'Dentro de la provincia', 'Fuera de la provincia', 'kg', 'tomán', 'Completar pedido',
  ],
  fr: [
    'Destinataire', 'Téléphone mobile', 'Code postal', 'Carte', 'Position enregistrée', 'Modifier l’adresse', 'Ajouter une nouvelle adresse',
    'Impossible de charger vos adresses. Réessayez.', 'Impossible de charger la vérification de la commande.', 'heure', 'heures', 'article', 'articles',
    'Livraison {estimate}', 'Créneaux de livraison du {day}', 'Frais de {percent} %',
    '. Les frais du prestataire de {percent} % apparaîtront sur votre facture avant le paiement.',
    'Dans la ville', 'Dans la province', 'En dehors de la province', 'kg', 'toman', 'Finaliser la commande',
  ],
  tr: [
    'Alıcı', 'Cep telefonu', 'Posta kodu', 'Harita', 'Konum kaydedildi', 'Adresi düzenle', 'Yeni adres ekle',
    'Adresleriniz yüklenemedi. Tekrar deneyin.', 'Sipariş incelemesi yüklenemedi.', 'saat', 'saat', 'ürün', 'ürün',
    'Teslimat {estimate}', '{day} teslimat saatleri', '%{percent} işlem ücreti',
    '. Sağlayıcının %{percent} işlem ücreti ödeme öncesinde faturanızda gösterilir.',
    'Şehir içi', 'İl içi', 'İl dışı', 'kg', 'tümen', 'Siparişi tamamla',
  ],
  it: [
    'Destinatario', 'Cellulare', 'Codice postale', 'Mappa', 'Posizione salvata', 'Modifica indirizzo', 'Aggiungi un nuovo indirizzo',
    'Impossibile caricare gli indirizzi. Riprova.', 'Impossibile caricare il riepilogo dell’ordine.', 'ora', 'ore', 'articolo', 'articoli',
    'Consegna {estimate}', 'Orari di consegna per {day}', 'Commissione del {percent}%',
    '. Prima del pagamento, la fattura mostrerà la commissione del {percent}% del fornitore.',
    'In città', 'Nella provincia', 'Fuori provincia', 'kg', 'toman', 'Completa l’ordine',
  ],
  pt: [
    'Destinatário', 'Telemóvel', 'Código postal', 'Mapa', 'Localização guardada', 'Editar morada', 'Adicionar nova morada',
    'Não foi possível carregar as suas moradas. Tente novamente.', 'Não foi possível carregar a revisão da encomenda.', 'hora', 'horas', 'artigo', 'artigos',
    'Entrega {estimate}', 'Horários de entrega para {day}', 'Taxa de {percent}%',
    '. A fatura apresentará a taxa de {percent}% do prestador antes do pagamento.',
    'Dentro da cidade', 'Dentro da província', 'Fora da província', 'kg', 'toman', 'Finalizar encomenda',
  ],
  ru: [
    'Получатель', 'Мобильный телефон', 'Почтовый индекс', 'Карта', 'Местоположение сохранено', 'Изменить адрес', 'Добавить новый адрес',
    'Не удалось загрузить адреса. Повторите попытку.', 'Не удалось загрузить проверку заказа.', 'час', 'ч.', 'товар', 'тов.',
    'Доставка {estimate}', 'Интервалы доставки на {day}', 'Комиссия {percent}%',
    '. До оплаты в счёте будет указана комиссия платёжного сервиса — {percent}%.',
    'В пределах города', 'В пределах провинции', 'За пределами провинции', 'кг', 'томан', 'Оформление заказа',
  ],
  uk: [
    'Одержувач', 'Мобільний телефон', 'Поштовий індекс', 'Карта', 'Місцеположення збережено', 'Редагувати адресу', 'Додати нову адресу',
    'Не вдалося завантажити адреси. Спробуйте ще раз.', 'Не вдалося завантажити перевірку замовлення.', 'година', 'год.', 'товар', 'тов.',
    'Доставка {estimate}', 'Час доставки на {day}', 'Комісія {percent}%',
    '. Рахунок відобразить комісію платіжного сервісу {percent}% перед оплатою.',
    'У межах міста', 'У межах провінції', 'Поза провінцією', 'кг', 'томан', 'Оформлення замовлення',
  ],
  nl: [
    'Ontvanger', 'Mobiel', 'Postcode', 'Kaart', 'Locatie opgeslagen', 'Adres bewerken', 'Nieuw adres toevoegen',
    'De adressen konden niet worden geladen. Probeer het opnieuw.', 'De bestelling kon niet worden geladen voor controle.', 'uur', 'uur', 'artikel', 'artikelen',
    'Bezorging {estimate}', 'Bezorgtijden voor {day}', '{percent}% toeslag',
    '. Op je factuur staat vóór betaling de toeslag van {percent}% van de betaalprovider.',
    'Binnen de stad', 'Binnen de provincie', 'Buiten de provincie', 'kg', 'toman', 'Afrekenen',
  ],
  sv: [
    'Mottagare', 'Mobilnummer', 'Postnummer', 'Karta', 'Plats sparad', 'Redigera adress', 'Lägg till ny adress',
    'Det gick inte att läsa in adresserna. Försök igen.', 'Det gick inte att läsa in ordergranskningen.', 'timme', 'timmar', 'vara', 'varor',
    'Leverans {estimate}', 'Leveranstider för {day}', 'Avgift på {percent} %',
    '. Fakturan visar betalningsleverantörens avgift på {percent} % innan du betalar.',
    'Inom staden', 'Inom provinsen', 'Utanför provinsen', 'kg', 'toman', 'Slutför beställning',
  ],
  pl: [
    'Odbiorca', 'Telefon komórkowy', 'Kod pocztowy', 'Mapa', 'Zapisano lokalizację', 'Edytuj adres', 'Dodaj nowy adres',
    'Nie udało się wczytać adresów. Spróbuj ponownie.', 'Nie udało się wczytać podsumowania do sprawdzenia.', 'godzina', 'godz.', 'produkt', 'prod.',
    'Dostawa {estimate}', 'Godziny dostawy w dniu {day}', 'Prowizja {percent}%',
    '. Przed płatnością na fakturze pojawi się prowizja dostawcy płatności w wysokości {percent}%.',
    'W obrębie miasta', 'W obrębie prowincji', 'Poza prowincją', 'kg', 'toman', 'Złóż zamówienie',
  ],
  az: [
    'Alıcı', 'Mobil telefon', 'Poçt kodu', 'Xəritə', 'Məkan saxlanıldı', 'Ünvanı redaktə et', 'Yeni ünvan əlavə et',
    'Ünvanları yükləmək mümkün olmadı. Yenidən cəhd edin.', 'Sifarişi yoxlamaq üçün açmaq mümkün olmadı.', 'saat', 'saat', 'məhsul', 'məhsul',
    'Çatdırılma {estimate}', '{day} üçün çatdırılma saatları', '{percent}% xidmət haqqı',
    '. Ödənişdən əvvəl provayderin {percent}% xidmət haqqı fakturada göstəriləcək.',
    'Şəhər daxilində', 'Vilayət daxilində', 'Vilayətdən kənar', 'kq', 'tümən', 'Sifarişi tamamla',
  ],
  id: [
    'Penerima', 'Ponsel', 'Kode pos', 'Peta', 'Lokasi disimpan', 'Edit alamat', 'Tambahkan alamat baru',
    'Alamat tidak dapat dimuat. Coba lagi.', 'Tinjauan pesanan tidak dapat dimuat.', 'jam', 'jam', 'barang', 'barang',
    'Pengiriman {estimate}', 'Waktu pengiriman untuk {day}', 'Biaya {percent}%',
    '. Faktur Anda akan menampilkan biaya penyedia sebesar {percent}% sebelum Anda membayar.',
    'Dalam kota', 'Dalam provinsi', 'Luar provinsi', 'kg', 'toman', 'Selesaikan pesanan',
  ],
  ja: [
    '受取人', '携帯電話', '郵便番号', '地図', '位置情報を保存しました', '住所を編集する', '新しい住所を追加する',
    '住所を読み込めませんでした。もう一度お試しください。', '注文確認を読み込めませんでした。', '時間', '時間', '点', '点',
    'お届け {estimate}', '{day} の配送時間帯', '手数料 {percent}%',
    '。お支払い前に、決済サービスの手数料 {percent}% が請求書に表示されます。',
    '市内', '州内', '州外', 'kg', 'トマン', '注文手続き',
  ],
  'zh-cn': [
    '收件人', '手机', '邮政编码', '地图', '位置已保存', '编辑地址', '添加新地址',
    '无法加载地址。请重试。', '无法加载订单核对详情。', '小时', '小时', '件商品', '件商品',
    '配送 {estimate}', '{day}的配送时段', '手续费 {percent}%',
    '。付款前，发票将显示支付服务商收取的 {percent}% 手续费。',
    '市内', '省内', '省外', '千克', '土曼', '结账',
  ],
  'zh-tw': [
    '收件人', '手機', '郵遞區號', '地圖', '位置已儲存', '編輯地址', '新增地址',
    '無法載入地址。請再試一次。', '無法載入訂單確認資料。', '小時', '小時', '件商品', '件商品',
    '配送 {estimate}', '{day}的配送時段', '手續費 {percent}%',
    '。付款前，發票會顯示付款服務商收取的 {percent}% 手續費。',
    '市內', '省內', '省外', '公斤', '土曼', '結帳',
  ],
  ko: [
    '받는 사람', '휴대전화', '우편번호', '지도', '위치 저장됨', '주소 수정', '새 주소 추가',
    '주소를 불러오지 못했습니다. 다시 시도해 주세요.', '주문 검토를 불러오지 못했습니다.', '시간', '시간', '개', '개',
    '배송 {estimate}', '{day}의 배송 시간', '수수료 {percent}%',
    '. 결제 전에 청구서에 결제 서비스의 수수료 {percent}%가 표시됩니다.',
    '시내', '도내', '도외', 'kg', '토만', '주문 결제',
  ],
  hi: [
    'प्राप्तकर्ता', 'मोबाइल', 'पिन कोड', 'नक्शा', 'स्थान सहेजा गया', 'पता संपादित करें', 'नया पता जोड़ें',
    'पते लोड नहीं हो सके। फिर से कोशिश करें।', 'ऑर्डर की समीक्षा लोड नहीं हो सकी।', 'घंटा', 'घंटे', 'सामान', 'सामान',
    'डिलीवरी {estimate}', '{day} के डिलीवरी समय', '{percent}% शुल्क',
    '। भुगतान से पहले चालान में सेवा प्रदाता का {percent}% शुल्क दिखेगा।',
    'शहर के भीतर', 'प्रांत के भीतर', 'प्रांत के बाहर', 'किग्रा', 'तोमान', 'ऑर्डर पूरा करें',
  ],
  bn: [
    'প্রাপক', 'মোবাইল', 'পোস্টকোড', 'মানচিত্র', 'অবস্থান সংরক্ষিত হয়েছে', 'ঠিকানা সম্পাদনা করুন', 'নতুন ঠিকানা যোগ করুন',
    'ঠিকানাগুলো লোড করা যায়নি। আবার চেষ্টা করুন।', 'অর্ডারের পর্যালোচনা খোলা যায়নি।', 'ঘণ্টা', 'ঘণ্টা', 'পণ্য', 'পণ্য',
    'ডেলিভারি {estimate}', '{day}-এর ডেলিভারির সময়', '{percent}% ফি',
    '। পেমেন্টের আগে ইনভয়েসে পরিষেবা প্রদানকারীর {percent}% ফি দেখা যাবে।',
    'শহরের মধ্যে', 'প্রদেশের মধ্যে', 'প্রদেশের বাইরে', 'কেজি', 'তোমান', 'অর্ডার সম্পন্ন করুন',
  ],
  ur: [
    'وصول کنندہ', 'موبائل', 'پوسٹل کوڈ', 'نقشہ', 'مقام محفوظ ہو گیا', 'پتے میں ترمیم کریں', 'نیا پتہ شامل کریں',
    'پتے لوڈ نہیں ہو سکے۔ دوبارہ کوشش کریں۔', 'آرڈر کا جائزہ لوڈ نہیں ہو سکا۔', 'گھنٹہ', 'گھنٹے', 'شے', 'اشیا',
    'ترسیل {estimate}', '{day} کے لیے ترسیل کے اوقات', '{percent}٪ فیس',
    '۔ ادائیگی سے پہلے انوائس پر سروس فراہم کنندہ کی {percent}٪ فیس دکھائی جائے گی۔',
    'شہر کے اندر', 'صوبے کے اندر', 'صوبے سے باہر', 'کلوگرام', 'تومان', 'آرڈر مکمل کریں',
  ],
  he: [
    'נמען', 'טלפון נייד', 'מיקוד', 'מפה', 'המיקום נשמר', 'עריכת כתובת', 'הוספת כתובת חדשה',
    'לא ניתן לטעון את הכתובות. אפשר לנסות שוב.', 'לא ניתן לטעון את סקירת ההזמנה.', 'שעה', 'שעות', 'פריט', 'פריטים',
    'משלוח {estimate}', 'מועדי משלוח ליום {day}', 'עמלה של {percent}%',
    '. לפני התשלום תוצג בחשבונית עמלת ספק התשלומים בסך {percent}%.',
    'בתוך העיר', 'בתוך המחוז', 'מחוץ למחוז', 'ק״ג', 'תומאן', 'השלמת ההזמנה',
  ],
  ckb: [
    'وەرگر', 'مۆبایل', 'کۆدی پۆستی', 'نەخشە', 'شوێن پاشەکەوت کرا', 'دەستکاری ناونیشان', 'زیادکردنی ناونیشانی نوێ',
    'ناونیشانەکان بار نەکران. دووبارە هەوڵ بدەوە.', 'پێداچوونەوەی داواکاری بار نەکرا.', 'کاتژمێر', 'کاتژمێر', 'کاڵا', 'کاڵا',
    'گەیاندن {estimate}', 'کاتەکانی گەیاندن بۆ {day}', 'کرێی {percent}٪',
    '. پێش پارەدان، کرێی {percent}٪ی دابینکەری پارەدان لە پسووڵەکەت دەردەکەوێت.',
    'ناو شار', 'ناو پارێزگا', 'دەرەوەی پارێزگا', 'کیلۆگرام', 'تمەن', 'تەواوکردنی داواکاری',
  ],
  ps: [
    'ترلاسه کوونکی', 'موبایل', 'پوستي کوډ', 'نقشه', 'ځای خوندي شو', 'پته سمه کړئ', 'نوې پته ورزیاته کړئ',
    'پتې پورته نه شوې. بیا هڅه وکړئ.', 'د فرمایش بیاکتنه پورته نه شوه.', 'ساعت', 'ساعتونه', 'توکی', 'توکي',
    'رسونه {estimate}', 'د {day} د رسونې وختونه', '{percent}٪ فیس',
    '۔ له تادیې مخکې به د خدمت‌وړاندې کوونکي {percent}٪ فیس په بیل کې وښودل شي.',
    'د ښار دننه', 'د ولایت دننه', 'له ولایت څخه بهر', 'کیلوګرام', 'تومان', 'فرمایش بشپړ کړئ',
  ],
}

export function extraCheckoutCopy(locale: Exclude<TranslationLocale, 'en'>) {
  const entries = extra[locale]
  return Object.fromEntries(source.map((key, index) => [key, entries[index]]))
}
