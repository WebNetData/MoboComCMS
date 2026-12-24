import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'

const id = '[1-9][0-9]{0,9}'
const date = '[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z'
const days = '[1-9][0-9]?|1[01][0-9]|120'
const domain = '([^\\s/<>]+\\.[^\\s/<>]+)'
const wallet = 'از کیف پول تمدید می‌شود؛ موجودی را بررسی کنید.'

export const domainLifecycleNotice = {
  path: '/dashboard/domains/',
  reminder: {
    title: 'زمان تمدید دامنه نزدیک است',
    key: `^domain:(${id}):due:(${days}):${date}$`,
    body: `^([۱-۹][۰-۹]{0,2}) روز تا انقضای ${domain} مانده است\\.( از کیف پول تمدید می‌شود؛ موجودی را بررسی کنید\\.)?$`,
  },
  expiry: {
    title: 'دامنهٔ شما منقضی شد',
    key: `^domain:(${id}):expired:${date}$`,
    body: `^${domain} منقضی شد\\. هرچه زودتر تمدید کنید تا از دست نرود\\.$`,
  },
} as const

type Copy = readonly [reminderTitle: string, daysLeft: string, expiryTitle: string, restore: string]
const copies: Record<TranslationLocale, Copy> = {
  en: ['Domain renewal is due soon', 'Days until expiry: {days}', 'Your domain has expired', 'Renew it as soon as possible to avoid losing it.'],
  ar: ['موعد تجديد النطاق قريب', 'الأيام المتبقية على انتهاء الصلاحية: {days}', 'انتهت صلاحية نطاقك', 'جدّده في أقرب وقت ممكن لتجنب فقدانه.'],
  tr: ['Alan adı yenileme tarihi yaklaşıyor', 'Sürenin dolmasına kalan gün: {days}', 'Alan adınızın süresi doldu', 'Alan adınızı kaybetmemek için en kısa sürede yenileyin.'],
  de: ['Die Domainverlängerung ist bald fällig', 'Tage bis zum Ablauf: {days}', 'Ihre Domain ist abgelaufen', 'Verlängern Sie sie so bald wie möglich, damit Sie sie nicht verlieren.'],
  fr: ['Le renouvellement du domaine approche', 'Jours avant expiration : {days}', 'Votre domaine a expiré', 'Renouvelez-le dès que possible pour éviter de le perdre.'],
  es: ['La renovación del dominio vence pronto', 'Días hasta la caducidad: {days}', 'Tu dominio ha caducado', 'Renuévalo lo antes posible para evitar perderlo.'],
  it: ['Il rinnovo del dominio è in scadenza', 'Giorni alla scadenza: {days}', 'Il tuo dominio è scaduto', 'Rinnovalo al più presto per evitare di perderlo.'],
  pt: ['A renovação do domínio vence em breve', 'Dias até a expiração: {days}', 'Seu domínio expirou', 'Renove-o o quanto antes para evitar perdê-lo.'],
  ru: ['Приближается срок продления домена', 'Дней до истечения срока: {days}', 'Срок действия домена истёк', 'Продлите его как можно скорее, чтобы не потерять.'],
  uk: ['Наближається строк продовження домену', 'Днів до закінчення строку: {days}', 'Строк дії домену минув', 'Продовжте його якнайшвидше, щоб не втратити.'],
  nl: ['De verlenging van het domein nadert', 'Dagen tot verloop: {days}', 'Je domein is verlopen', 'Verleng het zo snel mogelijk om het niet te verliezen.'],
  sv: ['Det är snart dags att förnya domänen', 'Dagar tills domänen löper ut: {days}', 'Din domän har gått ut', 'Förnya den så snart som möjligt för att behålla den.'],
  pl: ['Zbliża się termin odnowienia domeny', 'Dni do wygaśnięcia: {days}', 'Twoja domena wygasła', 'Odnów ją jak najszybciej, aby jej nie stracić.'],
  hi: ['डोमेन के नवीनीकरण की तारीख नज़दीक है', 'समाप्ति तक शेष दिन: {days}', 'आपके डोमेन की अवधि समाप्त हो गई है', 'डोमेन बनाए रखने के लिए जल्द से जल्द उसका नवीनीकरण करें।'],
  ur: ['ڈومین کی تجدید کی تاریخ قریب ہے', 'میعاد ختم ہونے تک باقی دن: {days}', 'آپ کے ڈومین کی میعاد ختم ہو گئی ہے', 'ڈومین برقرار رکھنے کے لیے جلد از جلد تجدید کریں۔'],
  bn: ['ডোমেন নবায়নের সময় ঘনিয়ে এসেছে', 'মেয়াদ শেষ হতে বাকি দিন: {days}', 'আপনার ডোমেনের মেয়াদ শেষ হয়েছে', 'ডোমেনটি রাখতে যত দ্রুত সম্ভব নবায়ন করুন।'],
  ja: ['ドメインの更新期限が近づいています', '有効期限までの日数：{days}', 'ドメインの有効期限が切れました', 'ドメインを失わないよう、できるだけ早く更新してください。'],
  ko: ['도메인 갱신 기한이 다가오고 있습니다', '만료까지 남은 일수: {days}', '도메인이 만료되었습니다', '도메인을 유지하려면 가능한 한 빨리 갱신하세요.'],
  'zh-cn': ['域名续费日期临近', '距离到期还有 {days} 天', '您的域名已过期', '请尽快续费，以免失去该域名。'],
  'zh-tw': ['網域續約日期將至', '距離到期還有 {days} 天', '您的網域已到期', '請儘快續約，以免失去該網域。'],
  az: ['Domenin yenilənmə tarixi yaxınlaşır', 'Müddətin bitməsinə qalan gün: {days}', 'Domeninizin müddəti bitib', 'Domeni itirməmək üçün mümkün qədər tez yeniləyin.'],
  id: ['Perpanjangan domain segera jatuh tempo', 'Hari tersisa hingga kedaluwarsa: {days}', 'Domain Anda telah kedaluwarsa', 'Segera perpanjang agar domain tidak hilang.'],
  he: ['מועד חידוש הדומיין מתקרב', 'ימים עד לפקיעת התוקף: {days}', 'תוקף הדומיין פג', 'חדשו אותו בהקדם כדי שלא תאבדו אותו.'],
  ckb: ['کاتی نوێکردنەوەی دۆمەین نزیکە', 'ڕۆژی ماوە تا بەسەرچوون: {days}', 'ماوەی دۆمەینەکەت بەسەرچووە', 'هەرچی زووتر نوێی بکەرەوە بۆ ئەوەی لە دەستی نەدەیت.'],
  ps: ['د ډومېن د نوي کولو نېټه نږدې ده', 'تر پای ته رسېدو پاتې ورځې: {days}', 'ستاسو د ډومېن موده پای ته رسېدلې ده', 'د ډومېن د ساتلو لپاره یې ژر تر ژره نوی کړئ.'],
}

const { path, reminder, expiry } = domainLifecycleNotice
const reminderKey = new RegExp(reminder.key)
const reminderBody = new RegExp(reminder.body)
const expiryKey = new RegExp(expiry.key)
const expiryBody = new RegExp(expiry.body)

export function domainLifecycleNoticeCopy(
  notice: { dedupeKey?: string; titleFa: string; href: string; bodyFa: string }, locale: TranslationLocale, walletTip: string,
) {
  if (!notice.dedupeKey) return undefined
  const [reminderTitle, daysLeft, expiryTitle, renew] = copies[locale]
  const lang = languageTag(locale)
  const due = notice.titleFa === reminder.title
  if (!due && notice.titleFa !== expiry.title) return undefined
  const key = (due ? reminderKey : expiryKey).exec(notice.dedupeKey)
  const body = (due ? reminderBody : expiryBody).exec(notice.bodyFa)
  if (!key || key[0] !== notice.dedupeKey || !body || body[0] !== notice.bodyFa || notice.href !== path + key[1]) return undefined
  if (!due) return { title: expiryTitle, body: `${expiryTitle} · ${body[1]}. ${renew}`, lang, bodyLang: lang }
  const count = Number(key[2])
  if (count.toLocaleString('fa-IR') !== body[1]) return undefined
  const status = daysLeft.replace('{days}', count.toLocaleString(lang))
  return { title: reminderTitle, body: `${status} · ${body[2]}${body[3] === ' ' + wallet ? `. ${walletTip}` : ''}`, lang, bodyLang: lang }
}
