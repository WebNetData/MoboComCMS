import type { TranslationLocale } from '@/i18n/publication-languages'
import { orderLineDeliveryCopy } from './order-line-delivery-copy'

const rows: Record<'fa' | TranslationLocale, readonly [title: string, older: string, open: string, close: string, code: string, error: string]> = {
  fa: ['هدیه‌های دیجیتال من', 'هدیه‌های قبلی', 'باز کردن هدیه', 'بستن جزئیات هدیه', 'کد هدیه', 'هدیه‌ها بارگذاری نشدند.'],
  en: ['My digital gifts', 'Older gifts', 'Open gift', 'Close gift details', 'Gift code', 'Could not load gifts.'],
  ar: ['هداياي الرقمية', 'الهدايا السابقة', 'فتح الهدية', 'إغلاق تفاصيل الهدية', 'رمز الهدية', 'تعذر تحميل الهدايا.'],
  tr: ['Dijital hediyelerim', 'Önceki hediyeler', 'Hediyeyi aç', 'Hediye ayrıntılarını kapat', 'Hediye kodu', 'Hediyeler yüklenemedi.'],
  de: ['Meine digitalen Geschenke', 'Ältere Geschenke', 'Geschenk öffnen', 'Geschenkdetails schließen', 'Geschenkcode', 'Geschenke konnten nicht geladen werden.'],
  fr: ['Mes cadeaux numériques', 'Cadeaux précédents', 'Ouvrir le cadeau', 'Fermer les détails du cadeau', 'Code du cadeau', 'Impossible de charger les cadeaux.'],
  es: ['Mis regalos digitales', 'Regalos anteriores', 'Abrir regalo', 'Cerrar detalles del regalo', 'Código del regalo', 'No se pudieron cargar los regalos.'],
  it: ['I miei regali digitali', 'Regali precedenti', 'Apri il regalo', 'Chiudi i dettagli del regalo', 'Codice regalo', 'Impossibile caricare i regali.'],
  pt: ['Os meus presentes digitais', 'Presentes anteriores', 'Abrir presente', 'Fechar detalhes do presente', 'Código do presente', 'Não foi possível carregar os presentes.'],
  ru: ['Мои цифровые подарки', 'Предыдущие подарки', 'Открыть подарок', 'Закрыть сведения о подарке', 'Код подарка', 'Не удалось загрузить подарки.'],
  uk: ['Мої цифрові подарунки', 'Попередні подарунки', 'Відкрити подарунок', 'Закрити деталі подарунка', 'Код подарунка', 'Не вдалося завантажити подарунки.'],
  nl: ['Mijn digitale cadeaus', 'Oudere cadeaus', 'Cadeau openen', 'Cadeaudetails sluiten', 'Cadeaucode', 'Cadeaus konden niet worden geladen.'],
  sv: ['Mina digitala gåvor', 'Tidigare gåvor', 'Öppna gåvan', 'Stäng gåvans detaljer', 'Gåvokod', 'Det gick inte att läsa in gåvorna.'],
  pl: ['Moje cyfrowe prezenty', 'Starsze prezenty', 'Otwórz prezent', 'Zamknij szczegóły prezentu', 'Kod prezentu', 'Nie udało się wczytać prezentów.'],
  hi: ['मेरे डिजिटल उपहार', 'पुराने उपहार', 'उपहार खोलें', 'उपहार का विवरण बंद करें', 'उपहार कोड', 'उपहार लोड नहीं हो सके।'],
  ur: ['میرے ڈیجیٹل تحائف', 'پرانے تحائف', 'تحفہ کھولیں', 'تحفے کی تفصیلات بند کریں', 'تحفے کا کوڈ', 'تحائف لوڈ نہیں ہو سکے۔'],
  bn: ['আমার ডিজিটাল উপহার', 'আগের উপহার', 'উপহার খুলুন', 'উপহারের বিস্তারিত বন্ধ করুন', 'উপহারের কোড', 'উপহার লোড করা যায়নি।'],
  ja: ['デジタルギフト一覧', '以前のギフト', 'ギフトを開く', 'ギフトの詳細を閉じる', 'ギフトコード', 'ギフトを読み込めませんでした。'],
  ko: ['내 디지털 선물', '이전 선물', '선물 열기', '선물 세부 정보 닫기', '선물 코드', '선물을 불러오지 못했습니다.'],
  'zh-cn': ['我的数字礼物', '较早的礼物', '打开礼物', '关闭礼物详情', '礼物代码', '无法加载礼物。'],
  'zh-tw': ['我的數位禮物', '較早的禮物', '開啟禮物', '關閉禮物詳細資訊', '禮物代碼', '無法載入禮物。'],
  az: ['Rəqəmsal hədiyyələrim', 'Əvvəlki hədiyyələr', 'Hədiyyəni aç', 'Hədiyyənin təfərrüatlarını bağla', 'Hədiyyə kodu', 'Hədiyyələr yüklənmədi.'],
  id: ['Hadiah digital saya', 'Hadiah sebelumnya', 'Buka hadiah', 'Tutup detail hadiah', 'Kode hadiah', 'Hadiah tidak dapat dimuat.'],
  he: ['המתנות הדיגיטליות שלי', 'מתנות קודמות', 'פתיחת מתנה', 'סגירת פרטי המתנה', 'קוד מתנה', 'לא ניתן לטעון את המתנות.'],
  ckb: ['دیارییە دیجیتاڵییەکانم', 'دیارییەکانی پێشوو', 'کردنەوەی دیاری', 'داخستنی وردەکاریی دیاری', 'کۆدی دیاری', 'دیارییەکان بار نەکران.'],
  ps: ['زما ډیجیټلي ډالۍ', 'پخوانۍ ډالۍ', 'ډالۍ پرانیزئ', 'د ډالۍ جزییات وتړئ', 'د ډالۍ کوډ', 'ډالۍ پورته نه شوې.'],
}

export function receivedDigitalGiftOwnedCopy(locale: 'fa' | TranslationLocale = 'fa') {
  const [title, older, open, close, code, error] = rows[locale]
  return { title, older, open, close, code, error }
}

export function receivedDigitalGiftCopy(locale: 'fa' | TranslationLocale = 'fa') {
  const delivery = orderLineDeliveryCopy(locale)
  return { ...receivedDigitalGiftOwnedCopy(locale), files: delivery.files, download: delivery.download,
    copy: delivery.copy, copied: delivery.copied, copyFailed: delivery.copyError, loading: delivery.loading, retry: delivery.retry }
}
