import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { domainLabelPattern, domainTaskNotice } from './domain-notice-envelope'

export const dnsRecordNotice = {
  ...domainTaskNotice,
  applied: 'اعمال رکورد DNS تأیید شد',
  rejected: 'درخواست رکورد DNS رد شد',
  body: `^${domainLabelPattern}(?: · (.+))?$`,
  bodyWithNote: `^${domainLabelPattern} · (.+)$`,
} as const

const copies: Record<TranslationLocale, readonly [accepted: string, acceptedBody: string, rejected: string, rejectedBody: string]> = {
  en: ['DNS record change recorded', 'The DNS record change for {domain} was recorded.', 'DNS record request rejected', 'The DNS record request for {domain} was rejected.'],
  ar: ['تم تسجيل تغيير سجل DNS', 'تم تسجيل تغيير سجل DNS للنطاق {domain}.', 'تم رفض طلب سجل DNS', 'تم رفض طلب سجل DNS للنطاق {domain}.'],
  tr: ['DNS kaydı değişikliği kaydedildi', '{domain} alan adının DNS kaydı değişikliği kaydedildi.', 'DNS kaydı isteği reddedildi', '{domain} alan adının DNS kaydı isteği reddedildi.'],
  de: ['Änderung des DNS-Eintrags erfasst', 'Die Änderung des DNS-Eintrags für {domain} wurde erfasst.', 'Antrag zum DNS-Eintrag abgelehnt', 'Der Antrag zum DNS-Eintrag für {domain} wurde abgelehnt.'],
  fr: ['Modification de l’enregistrement DNS enregistrée', 'La modification de l’enregistrement DNS pour {domain} a été enregistrée.', 'Demande de modification DNS rejetée', 'La demande concernant l’enregistrement DNS de {domain} a été rejetée.'],
  es: ['Cambio del registro DNS registrado', 'Se registró el cambio del registro DNS de {domain}.', 'Solicitud de registro DNS rechazada', 'Se rechazó la solicitud sobre el registro DNS de {domain}.'],
  it: ['Modifica del record DNS registrata', 'La modifica del record DNS di {domain} è stata registrata.', 'Richiesta relativa al record DNS respinta', 'La richiesta relativa al record DNS di {domain} è stata respinta.'],
  pt: ['Alteração do registro DNS registrada', 'A alteração do registro DNS de {domain} foi registrada.', 'Solicitação de registro DNS rejeitada', 'A solicitação sobre o registro DNS de {domain} foi rejeitada.'],
  ru: ['Изменение записи DNS зарегистрировано', 'Изменение записи DNS для домена {domain} зарегистрировано.', 'Запрос на изменение записи DNS отклонён', 'Запрос по записи DNS для домена {domain} отклонён.'],
  uk: ['Зміну запису DNS зареєстровано', 'Зміну запису DNS для домену {domain} зареєстровано.', 'Запит щодо запису DNS відхилено', 'Запит щодо запису DNS для домену {domain} відхилено.'],
  nl: ['Wijziging van het DNS-record geregistreerd', 'De wijziging van het DNS-record voor {domain} is geregistreerd.', 'Verzoek voor DNS-record afgewezen', 'Het verzoek voor het DNS-record van {domain} is afgewezen.'],
  sv: ['Ändringen av DNS-posten har registrerats', 'Ändringen av DNS-posten för {domain} har registrerats.', 'Begäran om DNS-post avslogs', 'Begäran om DNS-posten för {domain} avslogs.'],
  pl: ['Zmiana rekordu DNS została zarejestrowana', 'Zarejestrowano zmianę rekordu DNS domeny {domain}.', 'Wniosek dotyczący rekordu DNS odrzucony', 'Odrzucono wniosek dotyczący rekordu DNS domeny {domain}.'],
  hi: ['DNS रिकॉर्ड में बदलाव दर्ज किया गया', '{domain} के DNS रिकॉर्ड में बदलाव दर्ज किया गया।', 'DNS रिकॉर्ड का अनुरोध अस्वीकार किया गया', '{domain} के DNS रिकॉर्ड का अनुरोध अस्वीकार किया गया।'],
  ur: ['DNS ریکارڈ کی تبدیلی درج ہو گئی', '{domain} کے DNS ریکارڈ کی تبدیلی درج کر دی گئی۔', 'DNS ریکارڈ کی درخواست مسترد ہو گئی', '{domain} کے DNS ریکارڈ کی درخواست مسترد کر دی گئی۔'],
  bn: ['DNS রেকর্ডের পরিবর্তন নথিভুক্ত হয়েছে', '{domain} ডোমেইনের DNS রেকর্ডের পরিবর্তন নথিভুক্ত হয়েছে।', 'DNS রেকর্ডের অনুরোধ প্রত্যাখ্যান করা হয়েছে', '{domain} ডোমেইনের DNS রেকর্ডের অনুরোধ প্রত্যাখ্যান করা হয়েছে।'],
  ja: ['DNS レコードの変更が記録されました', '{domain} の DNS レコードの変更が記録されました。', 'DNS レコードの申請が却下されました', '{domain} の DNS レコードの申請が却下されました。'],
  ko: ['DNS 레코드 변경이 기록되었습니다', '{domain}의 DNS 레코드 변경이 기록되었습니다.', 'DNS 레코드 요청이 거절되었습니다', '{domain}의 DNS 레코드 요청이 거절되었습니다.'],
  'zh-cn': ['DNS 记录变更已记录', '域名 {domain} 的 DNS 记录变更已记录。', 'DNS 记录请求已拒绝', '域名 {domain} 的 DNS 记录请求已被拒绝。'],
  'zh-tw': ['DNS 記錄變更已登錄', '網域 {domain} 的 DNS 記錄變更已登錄。', 'DNS 記錄請求已拒絕', '網域 {domain} 的 DNS 記錄請求已被拒絕。'],
  az: ['DNS qeydinin dəyişikliyi qeydə alındı', '{domain} domeninin DNS qeydinin dəyişikliyi qeydə alındı.', 'DNS qeydi sorğusu rədd edildi', '{domain} domeninin DNS qeydi sorğusu rədd edildi.'],
  id: ['Perubahan rekaman DNS dicatat', 'Perubahan rekaman DNS untuk {domain} telah dicatat.', 'Permintaan rekaman DNS ditolak', 'Permintaan terkait rekaman DNS untuk {domain} ditolak.'],
  he: ['השינוי ברשומת DNS תועד', 'השינוי ברשומת ה-DNS של {domain} תועד.', 'הבקשה לרשומת DNS נדחתה', 'הבקשה לרשומת ה-DNS של {domain} נדחתה.'],
  ckb: ['گۆڕینی تۆماری DNS تۆمار کرا', 'گۆڕینی تۆماری DNS بۆ دۆمەینی {domain} تۆمار کرا.', 'داواکاری تۆماری DNS ڕەت کرایەوە', 'داواکاری تۆماری DNS بۆ دۆمەینی {domain} ڕەت کرایەوە.'],
  ps: ['د DNS ریکارډ بدلون ثبت شو', 'د {domain} ډومېن د DNS ریکارډ بدلون ثبت شو.', 'د DNS ریکارډ غوښتنه رد شوه', 'د {domain} ډومېن د DNS ریکارډ غوښتنه رد شوه.'],
}

type Decision = 'applied' | 'rejected'

function renderCopy(decision: Decision, domain: string, locale: TranslationLocale) {
  const [acceptedTitle, acceptedBody, rejectedTitle, rejectedBody] = copies[locale]
  const [title, template] = decision === 'applied' ? [acceptedTitle, acceptedBody] : [rejectedTitle, rejectedBody]
  return { title, body: template.replace('{domain}', () => domain) }
}

export function dnsRecordNoticeSource(decision: Decision, domain: string, note: string) {
  const { title: titleEn, body } = renderCopy(decision, domain, 'en')
  const suffix = note ? ` · ${note}` : ''
  return { titleFa: dnsRecordNotice[decision], bodyFa: domain + suffix, titleEn, bodyEn: body + suffix }
}

const keyPattern = new RegExp(dnsRecordNotice.key)
const bodyPattern = new RegExp(dnsRecordNotice.body, 's')

/** Match system copy and retain the reviewer’s original note separately. */
export function dnsRecordNoticeCopy(
  notice: { kind: string; href: string; dedupeKey?: string | null; titleFa: string; bodyFa: string },
  locale: TranslationLocale,
) {
  const decision = notice.titleFa === dnsRecordNotice.applied ? 'applied'
    : notice.titleFa === dnsRecordNotice.rejected ? 'rejected' : null
  if (!decision || notice.kind !== dnsRecordNotice.kind || !notice.dedupeKey) return undefined

  const key = keyPattern.exec(notice.dedupeKey)
  if (!key || key[0] !== notice.dedupeKey || notice.href !== dnsRecordNotice.path + key[1]) return undefined
  const body = bodyPattern.exec(notice.bodyFa)
  if (!body || body[0] !== notice.bodyFa || (decision === 'rejected' && !body[2])) return undefined

  return { ...renderCopy(decision, body[1], locale), lang: languageTag(locale), note: body[2] }
}
