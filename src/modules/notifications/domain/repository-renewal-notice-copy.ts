import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'

const keyPrefix = '^repository:platform:[1-9][0-9]{0,9}:'
const timestamp = '[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]\\.[0-9]{3}Z$'
const path = '^/dashboard/licenses$'
const body = '^وضعیت فعلی و گزینه‌های تمدید را در لایسنس‌های من ببینید\\.$'

export const repositoryRenewalTemplates = [
  {
    kind: 'REPOSITORY_PLATFORM_EXPIRING', key: keyPrefix + 'expiring:' + timestamp,
    path, title: '^اشتراک پایهٔ موبوکام رو به پایان است$', body,
  },
  {
    kind: 'REPOSITORY_PLATFORM_EXPIRED', key: keyPrefix + 'expired:' + timestamp,
    path, title: '^اشتراک پایهٔ موبوکام منقضی شد$', body,
  },
] as const

type Copy = readonly [expiringTitle: string, expiredTitle: string, body: string]

const copies: Record<TranslationLocale, Copy> = {
  en: ['Your MoboCom subscription will expire soon', 'Your MoboCom subscription expired', 'Review the current status and renewal options in My licences.'],
  ar: ['سينتهي اشتراكك في موبوكام قريبًا', 'انتهى اشتراكك في موبوكام', 'راجع حالة اشتراكك الحالية وخيارات التجديد في «تراخيصي».'],
  tr: ['MoboCom aboneliğiniz yakında sona erecek', 'MoboCom aboneliğiniz sona erdi', 'Güncel durumu ve yenileme seçeneklerini Lisanslarım bölümünde inceleyin.'],
  de: ['Ihr MoboCom-Abonnement läuft bald ab', 'Ihr MoboCom-Abonnement ist abgelaufen', 'Unter „Meine Lizenzen“ finden Sie den aktuellen Status und die Verlängerungsoptionen.'],
  fr: ['Votre abonnement MoboCom expire bientôt', 'Votre abonnement MoboCom a expiré', 'Consultez le statut actuel de votre abonnement et les options de renouvellement dans « Mes licences ».'],
  es: ['Tu suscripción a MoboCom está a punto de caducar', 'Tu suscripción a MoboCom ha caducado', 'Consulta el estado actual y las opciones de renovación en «Mis licencias».'],
  it: ['Il tuo abbonamento a MoboCom sta per scadere', 'Il tuo abbonamento a MoboCom è scaduto', 'Controlla lo stato attuale e le opzioni di rinnovo in «Le mie licenze».'],
  pt: ['A sua assinatura do MoboCom expira em breve', 'A sua assinatura do MoboCom expirou', 'Consulte o estado atual e as opções de renovação em «As minhas licenças».'],
  ru: ['Срок вашей подписки MoboCom скоро истечёт', 'Срок вашей подписки MoboCom истёк', 'Текущий статус и варианты продления доступны в разделе «Мои лицензии».'],
  uk: ['Термін дії вашої підписки MoboCom незабаром закінчиться', 'Термін дії вашої підписки MoboCom закінчився', 'Перегляньте поточний стан і варіанти продовження в розділі «Мої ліцензії».'],
  nl: ['Je MoboCom-abonnement loopt binnenkort af', 'Je MoboCom-abonnement is verlopen', 'Bekijk de huidige status en de verlengingsopties bij ‘Mijn licenties’.'],
  sv: ['Din MoboCom-prenumeration löper snart ut', 'Din MoboCom-prenumeration har löpt ut', 'Se aktuell status och alternativ för förnyelse under ”Mina licenser”.'],
  pl: ['Twoja subskrypcja MoboCom wkrótce wygaśnie', 'Twoja subskrypcja MoboCom wygasła', 'Sprawdź bieżący stan i opcje odnowienia w sekcji „Moje licencje”.'],
  hi: ['आपकी MoboCom सदस्यता जल्द समाप्त होगी', 'आपकी MoboCom सदस्यता समाप्त हो गई है', 'वर्तमान स्थिति और नवीनीकरण के विकल्प «मेरे लाइसेंस» में देखें।'],
  ur: ['آپ کی موبوکام سبسکرپشن جلد ختم ہو جائے گی', 'آپ کی موبوکام سبسکرپشن ختم ہو گئی ہے', 'موجودہ حیثیت اور تجدید کے اختیارات «میرے لائسنس» میں دیکھیں۔'],
  bn: ['আপনার MoboCom সাবস্ক্রিপশনের মেয়াদ শিগগিরই শেষ হবে', 'আপনার MoboCom সাবস্ক্রিপশনের মেয়াদ শেষ হয়েছে', 'বর্তমান অবস্থা ও নবায়নের বিকল্পগুলো «আমার লাইসেন্স» বিভাগে দেখুন।'],
  ja: ['MoboCom のサブスクリプションはまもなく期限切れになります', 'MoboCom のサブスクリプションの期限が切れました', '現在の状態と更新オプションは「マイライセンス」で確認できます。'],
  ko: ['MoboCom 구독이 곧 만료됩니다', 'MoboCom 구독이 만료되었습니다', '‘내 라이선스’에서 현재 상태와 갱신 옵션을 확인하세요.'],
  'zh-cn': ['您的 MoboCom 订阅即将到期', '您的 MoboCom 订阅已到期', '请在“我的许可证”中查看当前状态和续订选项。'],
  'zh-tw': ['您的 MoboCom 訂閱即將到期', '您的 MoboCom 訂閱已到期', '請在「我的授權」中查看目前狀態和續訂選項。'],
  az: ['MoboCom abunəliyinizin müddəti tezliklə bitəcək', 'MoboCom abunəliyinizin müddəti bitib', 'Cari vəziyyəti və yeniləmə seçimlərini «Lisenziyalarım» bölməsində yoxlayın.'],
  id: ['Langganan MoboCom Anda akan segera berakhir', 'Langganan MoboCom Anda telah berakhir', 'Lihat status saat ini dan opsi perpanjangan di “Lisensi Saya”.'],
  he: ['תוקף המינוי שלך ל־MoboCom עומד לפוג', 'תוקף המינוי שלך ל־MoboCom פג', 'אפשר לבדוק את המצב הנוכחי ואת אפשרויות החידוש ב״רישיונות שלי״.'],
  ckb: ['بەشداریکردنەکەت لە مۆبۆکام بەم زووانە بەسەر دەچێت', 'بەشداریکردنەکەت لە مۆبۆکام بەسەرچووە', 'دۆخی ئێستا و هەڵبژاردەکانی نوێکردنەوە لە «مۆڵەتەکانم» ببینە.'],
  ps: ['ستاسو د موبوکام ګډون به ژر پای ته ورسېږي', 'ستاسو د موبوکام ګډون پای ته رسېدلی دی', 'اوسنی حالت او د نوي کولو اختیارونه په «زما جوازونه» کې وګورئ.'],
}

const patterns = repositoryRenewalTemplates.map(template => ({
  kind: template.kind,
  key: new RegExp(template.key), path: new RegExp(template.path),
  title: new RegExp(template.title), body: new RegExp(template.body),
}))

function matches(pattern: RegExp, value: string) {
  return pattern.exec(value)?.[0] === value
}

export function repositoryRenewalNoticeCopy(
  notice: { kind: string; dedupeKey?: string; titleFa: string; bodyFa: string; href: string },
  locale: TranslationLocale,
) {
  const { dedupeKey, href, titleFa, bodyFa } = notice
  const template = patterns.find(pattern => pattern.kind === notice.kind)
  if (!template || !dedupeKey || !matches(template.key, dedupeKey) || !matches(template.path, href)
    || !matches(template.title, titleFa) || !matches(template.body, bodyFa)) return undefined

  const [expiring, expired, body] = copies[locale]
  const lang = languageTag(locale)
  return { title: template.kind === 'REPOSITORY_PLATFORM_EXPIRED' ? expired : expiring, body, lang, bodyLang: lang }
}
