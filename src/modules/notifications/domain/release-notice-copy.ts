import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'

export const releaseNotice = {
  kind: 'SYSTEM',
  path: '/admin/updates',
  key: '^update:([0-9]{1,16}[.][0-9]{1,16}[.][0-9]{1,16}):[1-9][0-9]{0,9}$',
  titlePrefix: 'نسخهٔ ',
  titleSuffix: ' منتشر شد',
  body: 'برای مشاهدهٔ تغییرات و به‌روزرسانی، صفحهٔ «به‌روزرسانی سایت» را باز کنید.',
} as const

const rows: Record<TranslationLocale, readonly [title: string, body: string]> = {
  en: ['Version {version} is available', 'Open Site updates to review the changes and update the site.'],
  ar: ['يتوفر الإصدار {version}', 'افتح تحديثات الموقع لمراجعة التغييرات وتحديث الموقع.'],
  tr: ['{version} sürümü hazır', 'Değişiklikleri incelemek ve siteyi güncellemek için Site güncellemeleri sayfasını açın.'],
  de: ['Version {version} ist verfügbar', 'Öffnen Sie Website-Updates, um die Änderungen zu prüfen und die Website zu aktualisieren.'],
  fr: ['La version {version} est disponible', 'Ouvrez les mises à jour du site pour consulter les changements et mettre le site à jour.'],
  es: ['La versión {version} está disponible', 'Abre las actualizaciones del sitio para consultar los cambios y actualizarlo.'],
  it: ['La versione {version} è disponibile', 'Apri gli aggiornamenti del sito per esaminare le modifiche e aggiornare il sito.'],
  pt: ['A versão {version} está disponível', 'Abra as atualizações do site para conferir as mudanças e atualizar o site.'],
  ru: ['Доступна версия {version}', 'Откройте раздел обновлений сайта, чтобы просмотреть изменения и обновить сайт.'],
  uk: ['Доступна версія {version}', 'Відкрийте оновлення сайту, щоб переглянути зміни й оновити сайт.'],
  nl: ['Versie {version} is beschikbaar', 'Open Site-updates om de wijzigingen te bekijken en de site bij te werken.'],
  sv: ['Version {version} är tillgänglig', 'Öppna webbplatsuppdateringar för att granska ändringarna och uppdatera webbplatsen.'],
  pl: ['Wersja {version} jest dostępna', 'Otwórz aktualizacje witryny, aby sprawdzić zmiany i zaktualizować witrynę.'],
  hi: ['संस्करण {version} उपलब्ध है', 'बदलाव देखने और साइट अपडेट करने के लिए साइट अपडेट पेज खोलें।'],
  ur: ['ورژن {version} دستیاب ہے', 'تبدیلیاں دیکھنے اور سائٹ اپ ڈیٹ کرنے کے لیے سائٹ اپ ڈیٹس کا صفحہ کھولیں۔'],
  bn: ['সংস্করণ {version} উপলভ্য', 'পরিবর্তন দেখতে ও সাইট হালনাগাদ করতে সাইট আপডেটের পাতা খুলুন।'],
  ja: ['バージョン {version} が利用可能です', 'サイト更新ページで変更内容を確認し、サイトを更新できます。'],
  ko: ['버전 {version}을 사용할 수 있습니다', '사이트 업데이트 페이지에서 변경 사항을 확인하고 사이트를 업데이트하세요.'],
  'zh-cn': ['版本 {version} 已发布', '打开网站更新页面，查看变更并更新网站。'],
  'zh-tw': ['版本 {version} 已發布', '開啟網站更新頁面，檢視變更並更新網站。'],
  az: ['{version} versiyası mövcuddur', 'Dəyişiklikləri yoxlamaq və saytı yeniləmək üçün sayt yeniləmələri səhifəsini açın.'],
  id: ['Versi {version} tersedia', 'Buka Pembaruan situs untuk memeriksa perubahan dan memperbarui situs.'],
  he: ['גרסה {version} זמינה', 'פתחו את דף עדכוני האתר כדי לעיין בשינויים ולעדכן את האתר.'],
  ckb: ['وەشانی {version} بەردەستە', 'پەڕەی نوێکردنەوەی ماڵپەڕ بکەرەوە بۆ بینینی گۆڕانکارییەکان و نوێکردنەوەی ماڵپەڕ.'],
  ps: ['{version} نسخه شتون لري', 'د بدلونونو د کتلو او وېب‌پاڼې د تازه کولو لپاره د وېب‌پاڼې د تازه‌کولو مخ پرانیزئ.'],
}

const releaseKey = new RegExp(releaseNotice.key)

/** Match only the updater's built-in notice and preserve the release identifier. */
export function releaseNoticeCopy(notice: { kind: string; href: string; dedupeKey?: string; titleFa: string; bodyFa: string }, locale: TranslationLocale) {
  if (notice.kind !== releaseNotice.kind || notice.href !== releaseNotice.path || !notice.dedupeKey || notice.bodyFa !== releaseNotice.body) return
  const found = releaseKey.exec(notice.dedupeKey)
  if (!found || found[0] !== notice.dedupeKey || notice.titleFa !== releaseNotice.titlePrefix + found[1] + releaseNotice.titleSuffix) return
  const [title, body] = rows[locale]
  const lang = languageTag(locale)
  return { title: title.replace('{version}', () => found[1]), body, lang, bodyLang: lang }
}
