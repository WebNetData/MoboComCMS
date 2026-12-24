import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { domainLifecycleNoticeCopy } from './domain-lifecycle-notice-copy'

const serviceId = '[1-9][0-9]{0,9}'
const stamp = '[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z'
const days = '[1-9]|[1-5][0-9]|60'
const persianDays = '[۱-۹][۰-۹]?'
const label = '([^\\r\\n]+)'
const wallet = 'از کیف پول تمدید می‌شود؛ موجودی را بررسی کنید.'
const openService = 'از صفحهٔ سرویس تمدید کنید.'
const overdue = 'سررسید سرویس گذشته است'
const upcoming = 'سررسید سرویس نزدیک است'

export const hostingRenewalNotice = {
  kind: 'HOSTING',
  automatic: {
    title: 'زمان تمدید سرویس نزدیک است',
    key: `^hosting:(${serviceId}):due:(${days}):${stamp}$`,
    path: '/dashboard/services/',
    body: `^(${persianDays}) روز تا سررسید «${label}» مانده است\\. (${wallet.slice(0, -1)}|${openService.slice(0, -1)})\\.$`,
  },
  manual: {
    title: 'یادآوری تمدید سرویس',
    key: `^hosting:(${serviceId}):due:manual:${stamp}$`,
    path: '/cloud/dashboard/services/',
    body: `^«${label}» · (${overdue}|${upcoming})\\. برای پیگیری تمدید، جزئیات سرویس را ببینید\\.$`,
  },
} as const

type Copy = readonly [title: string, dueIn: string, upcoming: string, overdue: string, service: string, wallet: string]
const copies: Record<TranslationLocale, Copy> = {
  en: ['Service renewal reminder', 'Days until renewal: {days}', 'Renewal is due soon', 'Renewal is overdue', 'Open the service details to review the renewal.', 'Check your wallet balance for automatic renewal.'],
  ar: ['تذكير بتجديد الخدمة', 'الأيام المتبقية على التجديد: {days}', 'موعد التجديد قريب', 'فات موعد التجديد', 'افتح تفاصيل الخدمة لمراجعة التجديد.', 'تحقق من رصيد محفظتك للتجديد التلقائي.'],
  tr: ['Hizmet yenileme hatırlatıcısı', 'Yenilemeye kalan gün: {days}', 'Yenileme tarihi yaklaşıyor', 'Yenileme tarihi geçti', 'Yenilemeyi incelemek için hizmet ayrıntılarını açın.', 'Otomatik yenileme için cüzdan bakiyenizi kontrol edin.'],
  de: ['Erinnerung an die Verlängerung des Dienstes', 'Tage bis zur Verlängerung: {days}', 'Die Verlängerung ist bald fällig', 'Die Verlängerung ist überfällig', 'Öffnen Sie die Dienstdetails, um die Verlängerung zu prüfen.', 'Prüfen Sie Ihr Guthaben für die automatische Verlängerung.'],
  fr: ['Rappel de renouvellement du service', 'Jours avant le renouvellement : {days}', 'Le renouvellement approche', 'Le renouvellement est en retard', 'Ouvrez les détails du service pour consulter le renouvellement.', 'Vérifiez le solde de votre portefeuille pour le renouvellement automatique.'],
  es: ['Recordatorio de renovación del servicio', 'Días hasta la renovación: {days}', 'La renovación vence pronto', 'El plazo de renovación ha vencido', 'Abre los detalles del servicio para revisar la renovación.', 'Comprueba el saldo de tu monedero para la renovación automática.'],
  it: ['Promemoria di rinnovo del servizio', 'Giorni al rinnovo: {days}', 'Il rinnovo è in scadenza', 'Il termine di rinnovo è scaduto', 'Apri i dettagli del servizio per controllare il rinnovo.', 'Controlla il saldo del portafoglio per il rinnovo automatico.'],
  pt: ['Lembrete de renovação do serviço', 'Dias até a renovação: {days}', 'A renovação vence em breve', 'O prazo de renovação já passou', 'Abra os detalhes do serviço para verificar a renovação.', 'Verifique o saldo da carteira para a renovação automática.'],
  ru: ['Напоминание о продлении услуги', 'Дней до продления: {days}', 'Срок продления скоро наступит', 'Срок продления истёк', 'Откройте сведения об услуге, чтобы проверить продление.', 'Проверьте баланс кошелька для автоматического продления.'],
  uk: ['Нагадування про продовження послуги', 'Днів до продовження: {days}', 'Наближається строк продовження', 'Строк продовження минув', 'Відкрийте відомості про послугу, щоб перевірити продовження.', 'Перевірте баланс гаманця для автоматичного продовження.'],
  nl: ['Herinnering voor verlenging van de dienst', 'Dagen tot verlenging: {days}', 'De verlengdatum nadert', 'De verlengdatum is verstreken', 'Open de dienstgegevens om de verlenging te bekijken.', 'Controleer je portemonneesaldo voor automatische verlenging.'],
  sv: ['Påminnelse om att förnya tjänsten', 'Dagar till förnyelse: {days}', 'Det är snart dags att förnya', 'Tiden för förnyelse har gått ut', 'Öppna tjänsteinformationen för att se över förnyelsen.', 'Kontrollera saldot i plånboken inför automatisk förnyelse.'],
  pl: ['Przypomnienie o odnowieniu usługi', 'Dni do odnowienia: {days}', 'Zbliża się termin odnowienia', 'Termin odnowienia minął', 'Otwórz szczegóły usługi, aby sprawdzić odnowienie.', 'Sprawdź saldo portfela, aby umożliwić automatyczne odnowienie.'],
  hi: ['सेवा नवीनीकरण की याद', 'नवीनीकरण तक शेष दिन: {days}', 'नवीनीकरण की तारीख नज़दीक है', 'नवीनीकरण की तारीख बीत चुकी है', 'नवीनीकरण की जानकारी के लिए सेवा का विवरण खोलें।', 'अपने-आप नवीनीकरण के लिए वॉलेट की शेष राशि देखें।'],
  ur: ['سروس کی تجدید کی یاد دہانی', 'تجدید تک باقی دن: {days}', 'تجدید کی تاریخ قریب ہے', 'تجدید کی تاریخ گزر چکی ہے', 'تجدید کا جائزہ لینے کے لیے سروس کی تفصیلات کھولیں۔', 'خودکار تجدید کے لیے اپنے بٹوے کا بیلنس دیکھیں۔'],
  bn: ['পরিষেবা নবায়নের স্মরণবার্তা', 'নবায়নের বাকি দিন: {days}', 'নবায়নের সময় ঘনিয়ে এসেছে', 'নবায়নের সময় পেরিয়ে গেছে', 'নবায়ন দেখতে পরিষেবার বিবরণ খুলুন।', 'স্বয়ংক্রিয় নবায়নের জন্য ওয়ালেটের ব্যালান্স দেখুন।'],
  ja: ['サービス更新のお知らせ', '更新までの日数：{days}', '更新期限が近づいています', '更新期限を過ぎています', 'サービスの詳細を開いて更新内容をご確認ください。', '自動更新に備えてウォレット残高をご確認ください。'],
  ko: ['서비스 갱신 알림', '갱신까지 남은 일수: {days}', '갱신 기한이 다가오고 있습니다', '갱신 기한이 지났습니다', '서비스 상세 페이지에서 갱신 내용을 확인하세요.', '자동 갱신을 위해 지갑 잔액을 확인하세요.'],
  'zh-cn': ['服务续订提醒', '距离续订还有 {days} 天', '续订日期临近', '续订已逾期', '请打开服务详情查看续订信息。', '请查看钱包余额以便自动续订。'],
  'zh-tw': ['服務續訂提醒', '距離續訂還有 {days} 天', '續訂日期將至', '續訂已逾期', '請開啟服務詳細資料以查看續訂資訊。', '請確認錢包餘額以便自動續訂。'],
  az: ['Xidmətin yenilənməsi barədə xatırlatma', 'Yenilənməyə qalan gün: {days}', 'Yenilənmə tarixi yaxınlaşır', 'Yenilənmə müddəti keçib', 'Yenilənməni yoxlamaq üçün xidmətin təfərrüatlarını açın.', 'Avtomatik yenilənmə üçün pul kisəsinin balansını yoxlayın.'],
  id: ['Pengingat perpanjangan layanan', 'Hari tersisa hingga perpanjangan: {days}', 'Perpanjangan segera jatuh tempo', 'Perpanjangan telah lewat jatuh tempo', 'Buka detail layanan untuk meninjau perpanjangan.', 'Periksa saldo dompet untuk perpanjangan otomatis.'],
  he: ['תזכורת לחידוש השירות', 'ימים עד לחידוש: {days}', 'מועד החידוש מתקרב', 'מועד החידוש חלף', 'פתחו את פרטי השירות כדי לבדוק את החידוש.', 'בדקו את יתרת הארנק לחידוש אוטומטי.'],
  ckb: ['بیرخستنەوەی نوێکردنەوەی خزمەتگوزاری', 'ڕۆژی ماوە بۆ نوێکردنەوە: {days}', 'کاتی نوێکردنەوە نزیکە', 'کاتی نوێکردنەوە تێپەڕیوە', 'وردەکارییەکانی خزمەتگوزاری بکەرەوە بۆ پشکنینی نوێکردنەوە.', 'باڵانسی جزدانەکەت بپشکنە بۆ نوێکردنەوەی خۆکار.'],
  ps: ['د خدمت د نوي کولو یادونه', 'تر نوي کولو پاتې ورځې: {days}', 'د نوي کولو نېټه نږدې ده', 'د نوي کولو نېټه تېره شوې ده', 'د نوي کولو د کتلو لپاره د خدمت جزئیات پرانیزئ.', 'د اتومات نوي کولو لپاره د بټوې بیلانس وګورئ.'],
}

const automaticKey = new RegExp(hostingRenewalNotice.automatic.key)
const automaticBody = new RegExp(hostingRenewalNotice.automatic.body)
const manualKey = new RegExp(hostingRenewalNotice.manual.key)
const manualBody = new RegExp(hostingRenewalNotice.manual.body)
export const hostingRenewalDigits = '۰۱۲۳۴۵۶۷۸۹'

function exactMatch(pattern: RegExp, value: string) {
  const match = pattern.exec(value)
  return match?.[0] === value ? match : undefined
}

export function hostingRenewalNoticeCopy(
  notice: { kind: string; dedupeKey?: string; href: string; titleFa: string; bodyFa: string }, locale: TranslationLocale,
) {
  if (notice.kind !== hostingRenewalNotice.kind || !notice.dedupeKey) return undefined
  const [title, dueIn, dueSoon, pastDue, serviceTip, walletTip] = copies[locale]
  if (notice.dedupeKey.startsWith('domain:')) return domainLifecycleNoticeCopy(notice, locale, walletTip)
  const lang = languageTag(locale)
  const copy = (status: string, service: string, tip: string) => ({ title, body: `${status} · “${service}”. ${tip}`, lang, bodyLang: lang })
  if (notice.titleFa === hostingRenewalNotice.manual.title) {
    const key = exactMatch(manualKey, notice.dedupeKey)
    const body = exactMatch(manualBody, notice.bodyFa)
    if (!key || !body || notice.href !== hostingRenewalNotice.manual.path + key[1]) return undefined
    return copy(body[2] === overdue ? pastDue : dueSoon, body[1], serviceTip)
  }
  if (notice.titleFa !== hostingRenewalNotice.automatic.title) return undefined
  const key = exactMatch(automaticKey, notice.dedupeKey)
  const body = exactMatch(automaticBody, notice.bodyFa)
  if (!key || !body || notice.href !== hostingRenewalNotice.automatic.path + key[1]) return undefined
  const count = body[1].replace(/[۰-۹]/g, digit => String(hostingRenewalDigits.indexOf(digit)))
  if (count !== key[2]) return undefined
  return copy(dueIn.replace('{days}', Number(count).toLocaleString(lang)), body[2], body[3] + '.' === wallet ? walletTip : serviceTip)
}
