import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { domainLabelPattern, domainTaskNotice } from './domain-notice-envelope'

export const cloudNameserverNotice = {
  kind: 'HOSTING',
  title: 'نیم‌سرورها در ثبت‌کننده اعمال شدند',
  key: '^cloud-result:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$',
  path: '^/cloud/dashboard/domains/[1-9][0-9]*$',
  body: `^ثبت‌کننده تغییر نیم‌سرورهای ${domainLabelPattern} را تأیید کرد\\.$`,
} as const

export const manualNameserverNotice = {
  ...domainTaskNotice,
  title: 'تغییر نیم‌سرور ثبت شد',
  body: `^کارشناس اعمال نیم‌سرورهای ${domainLabelPattern} را تأیید کرد\\.$`,
} as const

type Copies = Record<TranslationLocale, readonly [title: string, body: string]>
const registrarCopies: Copies = {
  en: ['Registrar nameservers updated', 'The registrar confirmed the nameserver change for {domain}.'],
  ar: ['تم تحديث خوادم الأسماء لدى جهة التسجيل', 'أكدت جهة التسجيل تغيير خوادم الأسماء للنطاق {domain}.'],
  tr: ['Kayıt kuruluşundaki ad sunucuları güncellendi', 'Kayıt kuruluşu, {domain} alan adının ad sunucusu değişikliğini onayladı.'],
  de: ['Nameserver beim Registrar aktualisiert', 'Der Registrar hat die Änderung der Nameserver für {domain} bestätigt.'],
  fr: ['Serveurs de noms mis à jour chez le bureau d’enregistrement', 'Le bureau d’enregistrement a confirmé la modification des serveurs de noms pour {domain}.'],
  es: ['Servidores de nombres actualizados en el registrador', 'El registrador confirmó el cambio de servidores de nombres de {domain}.'],
  it: ['Server dei nomi aggiornati presso il registrar', 'Il registrar ha confermato la modifica dei server dei nomi per {domain}.'],
  pt: ['Servidores de nomes atualizados no registrador', 'O registrador confirmou a alteração dos servidores de nomes de {domain}.'],
  ru: ['Серверы имён у регистратора обновлены', 'Регистратор подтвердил изменение серверов имён для домена {domain}.'],
  uk: ['Сервери імен у реєстратора оновлено', 'Реєстратор підтвердив зміну серверів імен для домену {domain}.'],
  nl: ['Naamservers bij de registrar bijgewerkt', 'De registrar heeft de wijziging van de naamservers voor {domain} bevestigd.'],
  sv: ['Namnservrarna hos registraren har uppdaterats', 'Registraren har bekräftat ändringen av namnservrarna för {domain}.'],
  pl: ['Serwery nazw u rejestratora zostały zaktualizowane', 'Rejestrator potwierdził zmianę serwerów nazw domeny {domain}.'],
  hi: ['रजिस्ट्रार के नेमसर्वर अपडेट हो गए', 'रजिस्ट्रार ने {domain} के नेमसर्वर में बदलाव की पुष्टि की।'],
  ur: ['رجسٹرار کے نیم سرورز اپ ڈیٹ ہو گئے', 'رجسٹرار نے {domain} کے نیم سرورز کی تبدیلی کی تصدیق کر دی۔'],
  bn: ['রেজিস্ট্রারের কাছে নেমসার্ভার আপডেট হয়েছে', 'রেজিস্ট্রার {domain} ডোমেইনের নেমসার্ভার পরিবর্তন নিশ্চিত করেছে।'],
  ja: ['レジストラのネームサーバーが更新されました', 'レジストラが {domain} のネームサーバーの変更を確認しました。'],
  ko: ['등록기관의 네임서버가 업데이트되었습니다', '등록기관에서 {domain}의 네임서버 변경을 확인했습니다.'],
  'zh-cn': ['注册商已更新名称服务器', '注册商已确认域名 {domain} 的名称服务器变更。'],
  'zh-tw': ['註冊商已更新名稱伺服器', '註冊商已確認網域 {domain} 的名稱伺服器變更。'],
  az: ['Qeydiyyatçıda ad serverləri yeniləndi', 'Qeydiyyatçı {domain} domeninin ad serverlərinin dəyişdirildiyini təsdiqlədi.'],
  id: ['Server nama di registrar telah diperbarui', 'Registrar mengonfirmasi perubahan server nama untuk {domain}.'],
  he: ['שרתי השמות עודכנו אצל רשם הדומיינים', 'רשם הדומיינים אישר את שינוי שרתי השמות של {domain}.'],
  ckb: ['ڕاژەکانی ناو لای تۆمارکەر نوێ کرانەوە', 'تۆمارکەر گۆڕینی ڕاژەکانی ناوی دۆمەینی {domain}ی پشتڕاست کردەوە.'],
  ps: ['د ثبتوونکي نوم‌سرورونه تازه شول', 'ثبتوونکي د {domain} ډومېن د نوم‌سرورونو بدلون تایید کړ.'],
}

const manualCopies: Copies = {
  en: ['Nameserver change recorded', 'A specialist confirmed that the nameservers for {domain} were applied.'],
  ar: ['تم تسجيل تغيير خوادم الأسماء', 'أكد المختص تطبيق خوادم الأسماء للنطاق {domain}.'],
  tr: ['Ad sunucusu değişikliği kaydedildi', 'Uzman, {domain} alan adının ad sunucularının uygulandığını onayladı.'],
  de: ['Änderung der Nameserver erfasst', 'Ein Mitarbeiter hat bestätigt, dass die Nameserver für {domain} übernommen wurden.'],
  fr: ['Modification des serveurs de noms enregistrée', 'Un spécialiste a confirmé que les serveurs de noms de {domain} ont été appliqués.'],
  es: ['Cambio de servidores de nombres registrado', 'Un especialista confirmó que se aplicaron los servidores de nombres de {domain}.'],
  it: ['Modifica dei server dei nomi registrata', 'Uno specialista ha confermato che i server dei nomi di {domain} sono stati applicati.'],
  pt: ['Alteração dos servidores de nomes registrada', 'Um especialista confirmou que os servidores de nomes de {domain} foram aplicados.'],
  ru: ['Изменение серверов имён зарегистрировано', 'Специалист подтвердил, что серверы имён для домена {domain} применены.'],
  uk: ['Зміну серверів імен зареєстровано', 'Фахівець підтвердив, що сервери імен для домену {domain} застосовано.'],
  nl: ['Wijziging van de naamservers geregistreerd', 'Een specialist heeft bevestigd dat de naamservers voor {domain} zijn toegepast.'],
  sv: ['Ändringen av namnservrarna har registrerats', 'En specialist har bekräftat att namnservrarna för {domain} har tillämpats.'],
  pl: ['Zmiana serwerów nazw została zarejestrowana', 'Specjalista potwierdził zastosowanie serwerów nazw dla domeny {domain}.'],
  hi: ['नेमसर्वर में बदलाव दर्ज किया गया', 'एक विशेषज्ञ ने पुष्टि की कि {domain} के नेमसर्वर लागू कर दिए गए हैं।'],
  ur: ['نیم سرورز کی تبدیلی درج ہو گئی', 'ایک ماہر نے تصدیق کی کہ {domain} کے نیم سرورز لاگو کر دیے گئے ہیں۔'],
  bn: ['নেমসার্ভার পরিবর্তন নথিভুক্ত হয়েছে', 'একজন বিশেষজ্ঞ নিশ্চিত করেছেন যে {domain} ডোমেইনের নেমসার্ভার প্রয়োগ করা হয়েছে।'],
  ja: ['ネームサーバーの変更が記録されました', '担当者が {domain} のネームサーバー設定の反映を確認しました。'],
  ko: ['네임서버 변경이 기록되었습니다', '담당자가 {domain}의 네임서버 설정이 적용되었음을 확인했습니다.'],
  'zh-cn': ['名称服务器变更已记录', '工作人员已确认域名 {domain} 的名称服务器设置已生效。'],
  'zh-tw': ['名稱伺服器變更已記錄', '專員已確認網域 {domain} 的名稱伺服器設定已生效。'],
  az: ['Ad serveri dəyişikliyi qeydə alındı', 'Mütəxəssis {domain} domeninin ad serverlərinin tətbiq olunduğunu təsdiqlədi.'],
  id: ['Perubahan server nama dicatat', 'Petugas mengonfirmasi bahwa pengaturan server nama untuk {domain} telah diterapkan.'],
  he: ['שינוי שרתי השמות תועד', 'נציג אישר ששרתי השמות של {domain} הוחלו.'],
  ckb: ['گۆڕینی ڕاژەکانی ناو تۆمار کرا', 'کارناس پشتڕاستی کردەوە کە ڕاژەکانی ناوی دۆمەینی {domain} جێبەجێ کراون.'],
  ps: ['د نوم‌سرورونو بدلون ثبت شو', 'یوه متخصص تایید کړه چې د {domain} ډومېن نوم‌سرورونه پلي شوي دي.'],
}

const registrarKey = new RegExp(cloudNameserverNotice.key)
const registrarPath = new RegExp(cloudNameserverNotice.path)
const registrarBody = new RegExp(cloudNameserverNotice.body)
const manualKey = new RegExp(manualNameserverNotice.key)
const manualBody = new RegExp(manualNameserverNotice.body)
const withDomain = (template: string, domain: string) => template.replace('{domain}', () => domain)

export function manualNameserverEnglish(domain: string) {
  const [titleEn, template] = manualCopies.en
  return { titleEn, bodyEn: withDomain(template, domain) }
}

/** Match the recorded confirmation and keep the original domain label. */
export function nameserverNoticeCopy(
  notice: { kind: string; href: string; dedupeKey?: string | null; titleFa: string; bodyFa: string },
  locale: TranslationLocale,
) {
  if (notice.kind !== cloudNameserverNotice.kind || !notice.dedupeKey) return undefined
  const manual = notice.titleFa === manualNameserverNotice.title
  if (manual) {
    const key = manualKey.exec(notice.dedupeKey)
    if (!key || key[0] !== notice.dedupeKey || notice.href !== manualNameserverNotice.path + key[1]) return undefined
  } else if (notice.titleFa !== cloudNameserverNotice.title ||
      registrarKey.exec(notice.dedupeKey)?.[0] !== notice.dedupeKey ||
      registrarPath.exec(notice.href)?.[0] !== notice.href) return undefined

  const body = (manual ? manualBody : registrarBody).exec(notice.bodyFa)
  if (!body || body[0] !== notice.bodyFa) return undefined
  const [title, template] = (manual ? manualCopies : registrarCopies)[locale]
  return { title, body: withDomain(template, body[1]), lang: languageTag(locale) }
}
