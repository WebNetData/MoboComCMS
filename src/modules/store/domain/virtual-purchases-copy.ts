import type { TranslationLocale } from '@/i18n/publication-languages'
import { orderLineDeliveryCopy } from './order-line-delivery-copy'

const keys = [
  'title', 'search', 'status', 'type', 'available', 'expired', 'revoked', 'pending', 'manual', 'empty',
  'loading', 'error', 'prev', 'next', 'order', 'orders', 'guide', 'delivered', 'reveal', 'noDetails', 'support', 'pagination',
] as const
type Copy = Record<(typeof keys)[number], string>
type TextRow<Fields> = { readonly [Index in keyof Fields]: string }
type SharedKeys = 'files' | 'codes' | 'retry' | 'expiry' | 'show' | 'hide' | 'download'
export type VirtualPurchasesCopy = Copy & Record<SharedKeys, string>

const rows: Record<'fa' | TranslationLocale, TextRow<typeof keys>> = {
  fa: [
    'محصولات مجازی من', 'جست‌وجو در خریدها', 'همهٔ وضعیت‌ها', 'همهٔ انواع', 'قابل استفاده', 'منقضی‌شده', 'لغوشده', 'در انتظار تحویل', 'حساب و تحویل دستی', 'موردی پیدا نشد.',
    'در حال بارگذاری…', 'بارگذاری خریدها ناموفق بود.', 'قبلی', 'بعدی', 'سفارش', 'سفارش‌های من', 'راهنمای استفاده', 'تحویل', 'نمایش اطلاعات تحویل', 'جزئیات تحویل هنوز آماده نیست.', 'پشتیبانی', 'صفحه‌بندی',
  ],
  en: [
    'My virtual products', 'Search purchases', 'All statuses', 'All types', 'Available', 'Expired', 'Revoked', 'Awaiting delivery', 'Accounts & manual delivery', 'No purchases found.',
    'Loading…', 'Could not load purchases.', 'Previous', 'Next', 'Order', 'My orders', 'Usage guide', 'Delivered', 'Show delivery details', 'Delivery details are not ready yet.', 'Support', 'Pagination',
  ],
  ar: [
    'منتجاتي الرقمية', 'البحث في المشتريات', 'كل الحالات', 'كل الأنواع', 'متاح', 'منتهي الصلاحية', 'ملغى', 'بانتظار التسليم', 'الحسابات والتسليم اليدوي', 'لم يتم العثور على مشتريات.',
    'جارٍ التحميل…', 'تعذّر تحميل المشتريات.', 'السابق', 'التالي', 'الطلب', 'طلباتي', 'دليل الاستخدام', 'تم التسليم', 'عرض تفاصيل التسليم', 'تفاصيل التسليم غير جاهزة بعد.', 'الدعم', 'التنقّل بين الصفحات',
  ],
  tr: [
    'Dijital ürünlerim', 'Satın alımlarda ara', 'Tüm durumlar', 'Tüm türler', 'Kullanılabilir', 'Süresi doldu', 'İptal edildi', 'Teslimat bekleniyor', 'Hesaplar ve manuel teslimat', 'Satın alım bulunamadı.',
    'Yükleniyor…', 'Satın alımlar yüklenemedi.', 'Önceki', 'Sonraki', 'Sipariş', 'Siparişlerim', 'Kullanım kılavuzu', 'Teslim edildi', 'Teslimat ayrıntılarını göster', 'Teslimat ayrıntıları henüz hazır değil.', 'Destek', 'Sayfalar arasında gezin',
  ],
  de: [
    'Meine digitalen Produkte', 'Käufe durchsuchen', 'Alle Status', 'Alle Typen', 'Verfügbar', 'Abgelaufen', 'Widerrufen', 'Lieferung ausstehend', 'Konten und manuelle Lieferung', 'Keine Käufe gefunden.',
    'Wird geladen…', 'Käufe konnten nicht geladen werden.', 'Zurück', 'Weiter', 'Bestellung', 'Meine Bestellungen', 'Nutzungsanleitung', 'Geliefert', 'Lieferdetails anzeigen', 'Die Lieferdetails sind noch nicht verfügbar.', 'Support', 'Seitennavigation',
  ],
  fr: [
    'Mes produits numériques', 'Rechercher des achats', 'Tous les états', 'Tous les types', 'Disponible', 'Expiré', 'Révoqué', 'En attente de livraison', 'Comptes et livraison manuelle', 'Aucun achat trouvé.',
    'Chargement…', 'Impossible de charger les achats.', 'Précédent', 'Suivant', 'Commande', 'Mes commandes', 'Guide d’utilisation', 'Livré', 'Afficher les détails de livraison', 'Les détails de livraison ne sont pas encore disponibles.', 'Assistance', 'Navigation entre les pages',
  ],
  es: [
    'Mis productos virtuales', 'Buscar compras', 'Todos los estados', 'Todos los tipos', 'Disponible', 'Caducado', 'Revocado', 'Pendiente de entrega', 'Cuentas y entrega manual', 'No se encontraron compras.',
    'Cargando…', 'No se pudieron cargar las compras.', 'Anterior', 'Siguiente', 'Pedido', 'Pedidos', 'Guía de uso', 'Entregado', 'Mostrar detalles de entrega', 'Los detalles de entrega aún no están disponibles.', 'Asistencia', 'Paginación',
  ],
  it: [
    'I miei prodotti digitali', 'Cerca negli acquisti', 'Tutti gli stati', 'Tutti i tipi', 'Disponibile', 'Scaduto', 'Revocato', 'In attesa di consegna', 'Account e consegna manuale', 'Nessun acquisto trovato.',
    'Caricamento…', 'Impossibile caricare gli acquisti.', 'Precedente', 'Successivo', 'Ordine', 'I miei ordini', 'Guida all’uso', 'Consegnato', 'Mostra i dettagli di consegna', 'I dettagli di consegna non sono ancora disponibili.', 'Assistenza', 'Navigazione tra le pagine',
  ],
  pt: [
    'Os meus produtos digitais', 'Pesquisar compras', 'Todos os estados', 'Todos os tipos', 'Disponível', 'Expirado', 'Revogado', 'A aguardar entrega', 'Contas e entrega manual', 'Não foram encontradas compras.',
    'A carregar…', 'Não foi possível carregar as compras.', 'Anterior', 'Seguinte', 'Encomenda', 'As minhas encomendas', 'Guia de utilização', 'Entregue', 'Mostrar detalhes da entrega', 'Os detalhes da entrega ainda não estão disponíveis.', 'Apoio', 'Paginação',
  ],
  ru: [
    'Мои цифровые товары', 'Поиск по покупкам', 'Все статусы', 'Все типы', 'Доступно', 'Срок истёк', 'Отозвано', 'Ожидает доставки', 'Аккаунты и ручная доставка', 'Покупки не найдены.',
    'Загрузка…', 'Не удалось загрузить покупки.', 'Назад', 'Далее', 'Заказ', 'Мои заказы', 'Руководство по использованию', 'Доставлено', 'Показать сведения о доставке', 'Сведения о доставке ещё не готовы.', 'Поддержка', 'Навигация по страницам',
  ],
  uk: [
    'Мої цифрові товари', 'Пошук покупок', 'Усі стани', 'Усі типи', 'Доступно', 'Термін дії минув', 'Відкликано', 'Очікує доставки', 'Облікові записи та ручна доставка', 'Покупок не знайдено.',
    'Завантаження…', 'Не вдалося завантажити покупки.', 'Назад', 'Далі', 'Замовлення', 'Мої замовлення', 'Посібник із використання', 'Доставлено', 'Показати відомості про доставку', 'Відомості про доставку ще недоступні.', 'Підтримка', 'Навігація сторінками',
  ],
  nl: [
    'Mijn digitale producten', 'Zoeken in aankopen', 'Alle statussen', 'Alle typen', 'Beschikbaar', 'Verlopen', 'Ingetrokken', 'In afwachting van levering', 'Accounts en handmatige levering', 'Geen aankopen gevonden.',
    'Bezig met laden…', 'De aankopen konden niet worden geladen.', 'Vorige', 'Volgende', 'Bestelling', 'Mijn bestellingen', 'Gebruikershandleiding', 'Geleverd', 'Leveringsdetails tonen', 'De leveringsdetails zijn nog niet beschikbaar.', 'Ondersteuning', 'Paginanavigatie',
  ],
  sv: [
    'Mina digitala produkter', 'Sök bland köp', 'Alla statusar', 'Alla typer', 'Tillgänglig', 'Utgången', 'Återkallad', 'Väntar på leverans', 'Konton och manuell leverans', 'Inga köp hittades.',
    'Läser in…', 'Det gick inte att läsa in köpen.', 'Föregående', 'Nästa', 'Beställning', 'Mina beställningar', 'Användarguide', 'Levererad', 'Visa leveransdetaljer', 'Leveransdetaljerna är inte tillgängliga än.', 'Support', 'Sidnavigering',
  ],
  pl: [
    'Moje produkty cyfrowe', 'Szukaj w zakupach', 'Wszystkie stany', 'Wszystkie typy', 'Dostępny', 'Wygasł', 'Cofnięty', 'Oczekuje na dostawę', 'Konta i dostawa ręczna', 'Nie znaleziono zakupów.',
    'Wczytywanie…', 'Nie udało się wczytać zakupów.', 'Poprzednia', 'Następna', 'Zamówienie', 'Moje zamówienia', 'Instrukcja obsługi', 'Dostarczono', 'Pokaż szczegóły dostawy', 'Szczegóły dostawy nie są jeszcze dostępne.', 'Pomoc', 'Nawigacja po stronach',
  ],
  hi: [
    'मेरे डिजिटल उत्पाद', 'खरीदारियाँ खोजें', 'सभी स्थितियाँ', 'सभी प्रकार', 'उपलब्ध', 'समय सीमा समाप्त', 'रद्द किया गया', 'डिलीवरी की प्रतीक्षा', 'खाते और मैन्युअल डिलीवरी', 'कोई खरीदारी नहीं मिली।',
    'लोड हो रहा है…', 'खरीदारियाँ लोड नहीं हो सकीं।', 'पिछला', 'अगला', 'ऑर्डर', 'मेरे ऑर्डर', 'उपयोग मार्गदर्शिका', 'डिलीवरी हो गई', 'डिलीवरी का विवरण दिखाएँ', 'डिलीवरी का विवरण अभी तैयार नहीं है।', 'सहायता', 'पृष्ठ नेविगेशन',
  ],
  ur: [
    'میری ڈیجیٹل مصنوعات', 'خریداریوں میں تلاش کریں', 'تمام حالتیں', 'تمام اقسام', 'دستیاب', 'میعاد ختم', 'منسوخ', 'ترسیل کا انتظار', 'اکاؤنٹس اور دستی ترسیل', 'کوئی خریداری نہیں ملی۔',
    'لوڈ ہو رہا ہے…', 'خریداریاں لوڈ نہیں ہو سکیں۔', 'پچھلا', 'اگلا', 'آرڈر', 'میرے آرڈرز', 'استعمال کی رہنمائی', 'ترسیل ہو گئی', 'ترسیل کی تفصیلات دکھائیں', 'ترسیل کی تفصیلات ابھی تیار نہیں ہیں۔', 'معاونت', 'صفحات میں نیویگیشن',
  ],
  bn: [
    'আমার ডিজিটাল পণ্য', 'কেনাকাটা খুঁজুন', 'সব অবস্থা', 'সব ধরন', 'ব্যবহারযোগ্য', 'মেয়াদ শেষ', 'বাতিল', 'সরবরাহের অপেক্ষায়', 'অ্যাকাউন্ট ও ম্যানুয়াল সরবরাহ', 'কোনো কেনাকাটা পাওয়া যায়নি।',
    'লোড হচ্ছে…', 'কেনাকাটার তালিকা লোড করা যায়নি।', 'আগের', 'পরের', 'অর্ডার', 'আমার অর্ডার', 'ব্যবহারের নির্দেশিকা', 'সরবরাহ করা হয়েছে', 'সরবরাহের বিস্তারিত দেখুন', 'সরবরাহের বিস্তারিত এখনো প্রস্তুত নয়।', 'সহায়তা', 'পৃষ্ঠা নেভিগেশন',
  ],
  ja: [
    '購入済みデジタル商品', '購入した商品を検索', 'すべての状態', 'すべての種類', '利用可能', '有効期限切れ', '取り消し済み', '提供待ち', 'アカウントと手動提供', '購入した商品が見つかりませんでした。',
    '読み込み中…', '購入した商品を読み込めませんでした。', '前へ', '次へ', '注文', '注文履歴', 'ご利用ガイド', '提供済み', '提供の詳細を表示', '提供の詳細はまだ用意されていません。', 'サポート', 'ページ移動',
  ],
  ko: [
    '내 디지털 상품', '구매 내역 검색', '모든 상태', '모든 유형', '이용 가능', '만료됨', '취소됨', '제공 대기 중', '계정 및 수동 제공', '구매한 상품을 찾을 수 없습니다.',
    '불러오는 중…', '구매 내역을 불러오지 못했습니다.', '이전', '다음', '주문', '내 주문', '이용 안내', '제공 완료', '제공 세부 정보 보기', '제공 세부 정보가 아직 준비되지 않았습니다.', '지원', '페이지 이동',
  ],
  'zh-cn': [
    '我的数字商品', '搜索购买记录', '全部状态', '全部类型', '可用', '已过期', '已撤销', '等待交付', '账户与人工交付', '未找到购买记录。',
    '正在加载…', '无法加载购买记录。', '上一页', '下一页', '订单', '我的订单', '使用指南', '已交付', '显示交付详情', '交付详情尚未就绪。', '支持', '分页',
  ],
  'zh-tw': [
    '我的數位商品', '搜尋購買記錄', '所有狀態', '所有類型', '可使用', '已過期', '已撤銷', '等待交付', '帳號與人工交付', '找不到購買記錄。',
    '載入中…', '無法載入購買記錄。', '上一頁', '下一頁', '訂單', '我的訂單', '使用指南', '已交付', '顯示交付詳情', '交付詳情尚未準備好。', '支援', '分頁',
  ],
  az: [
    'Rəqəmsal məhsullarım', 'Alışlarda axtarın', 'Bütün vəziyyətlər', 'Bütün növlər', 'Əlçatan', 'Müddəti bitib', 'Ləğv edilib', 'Çatdırılma gözlənilir', 'Hesablar və əl ilə çatdırılma', 'Alış tapılmadı.',
    'Yüklənir…', 'Alışlar yüklənə bilmədi.', 'Əvvəlki', 'Növbəti', 'Sifariş', 'Sifarişlərim', 'İstifadə təlimatı', 'Çatdırılıb', 'Çatdırılma təfərrüatlarını göstərin', 'Çatdırılma təfərrüatları hələ hazır deyil.', 'Dəstək', 'Səhifələr arasında keçid',
  ],
  id: [
    'Produk digital saya', 'Cari pembelian', 'Semua status', 'Semua jenis', 'Tersedia', 'Kedaluwarsa', 'Dicabut', 'Menunggu pengiriman', 'Akun dan pengiriman manual', 'Tidak ada pembelian yang ditemukan.',
    'Memuat…', 'Pembelian tidak dapat dimuat.', 'Sebelumnya', 'Berikutnya', 'Pesanan', 'Pesanan saya', 'Panduan penggunaan', 'Terkirim', 'Tampilkan rincian pengiriman', 'Rincian pengiriman belum tersedia.', 'Bantuan', 'Navigasi halaman',
  ],
  he: [
    'המוצרים הדיגיטליים שלי', 'חיפוש ברכישות', 'כל המצבים', 'כל הסוגים', 'זמין', 'פג תוקף', 'בוטל', 'ממתין למסירה', 'חשבונות ומסירה ידנית', 'לא נמצאו רכישות.',
    'בטעינה…', 'לא ניתן לטעון את הרכישות.', 'הקודם', 'הבא', 'הזמנה', 'ההזמנות שלי', 'מדריך שימוש', 'נמסר', 'הצגת פרטי המסירה', 'פרטי המסירה עדיין אינם זמינים.', 'תמיכה', 'ניווט בין עמודים',
  ],
  ckb: [
    'بەرهەمە دیجیتاڵییەکانم', 'گەڕان لە کڕینەکان', 'هەموو دۆخەکان', 'هەموو جۆرەکان', 'بەردەستە', 'ماوەکەی بەسەرچووە', 'هەڵوەشێنرایەوە', 'چاوەڕوانی گەیاندن', 'هەژمار و گەیاندنی دەستی', 'هیچ کڕینێک نەدۆزرایەوە.',
    'باردەکرێت…', 'کڕینەکان بارنەکران.', 'پێشوو', 'دواتر', 'داواکاری', 'داواکارییەکانم', 'ڕێنمای بەکارهێنان', 'گەیەنرا', 'وردەکاریی گەیاندن پیشان بدە', 'وردەکاریی گەیاندن هێشتا ئامادە نییە.', 'پشتیوانی', 'گەڕان بە نێوان پەڕەکان',
  ],
  ps: [
    'زما ډیجیټلي توکي', 'پېرودونه ولټوئ', 'ټول حالتونه', 'ټول ډولونه', 'شته', 'وخت یې تېر شوی', 'لغوه شوی', 'د سپارلو په تمه', 'حسابونه او لاسي سپارل', 'هېڅ پېرود ونه موندل شو.',
    'بارېږي…', 'پېرودونه بار نه شول.', 'مخکینی', 'بل', 'فرمایش', 'زما فرمایشونه', 'د کارولو لارښود', 'وسپارل شو', 'د سپارلو جزییات وښایئ', 'د سپارلو جزییات لا چمتو نه دي.', 'ملاتړ', 'د پاڼو تګ راتګ',
  ],
}

// These are purchase types, including items still awaiting delivery.
const itemTypes: Record<'fa' | TranslationLocale, readonly [files: string, codes: string]> = {
  fa: ['فایل‌ها', 'کدها'], en: ['Files', 'Codes'], ar: ['الملفات', 'الرموز'], tr: ['Dosyalar', 'Kodlar'],
  de: ['Dateien', 'Codes'], fr: ['Fichiers', 'Codes'], es: ['Archivos', 'Códigos'], it: ['File', 'Codici'],
  pt: ['Ficheiros', 'Códigos'], ru: ['Файлы', 'Коды'], uk: ['Файли', 'Коди'], nl: ['Bestanden', 'Codes'],
  sv: ['Filer', 'Koder'], pl: ['Pliki', 'Kody'], hi: ['फ़ाइलें', 'कोड'], ur: ['فائلیں', 'کوڈز'],
  bn: ['ফাইল', 'কোড'], ja: ['ファイル', 'コード'], ko: ['파일', '코드'], 'zh-cn': ['文件', '代码'],
  'zh-tw': ['檔案', '代碼'], az: ['Fayllar', 'Kodlar'], id: ['Berkas', 'Kode'], he: ['קבצים', 'קודים'],
  ckb: ['فایلەکان', 'کۆدەکان'], ps: ['فایلونه', 'کوډونه'],
}

export function virtualPurchasesCopy(locale: 'fa' | TranslationLocale = 'fa'): VirtualPurchasesCopy {
  const copy = Object.fromEntries(keys.map((key, index) => [key, rows[locale][index]])) as Copy
  const delivery = orderLineDeliveryCopy(locale)
  const [files, codes] = itemTypes[locale]
  return {
    ...copy,
    files,
    codes,
    retry: delivery.retry,
    expiry: delivery.expires,
    show: locale === 'fa' ? 'نمایش' : locale === 'en' ? 'Reveal' : delivery.showValue,
    hide: locale === 'fa' ? 'پنهان‌کردن' : locale === 'en' ? 'Hide' : delivery.hideValue,
    download: delivery.download,
  }
}
