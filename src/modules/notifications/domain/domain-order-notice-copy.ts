import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { domainLabelPattern, domainTaskNotice } from './domain-notice-envelope'

const year = '[1-9][0-9]{3,5}'
const leapYear = '(?:[1-9][0-9]{1,3}(?:0[48]|[2468][048]|[13579][26])|(?:[1-9][0-9]{0,2})?(?:[2468][048]|[13579][26])00)'
const datePattern = `((?:[1-9]|[12][0-9]|3[01]) (?:January|March|May|July|August|October|December) ${year}|(?:[1-9]|[12][0-9]|30) (?:April|June|September|November) ${year}|(?:[1-9]|1[0-9]|2[0-8]) February ${year}|29 February ${leapYear})`
const cancelTail = '(مبلغ به کیف پول شما برگشت|بازپرداخت سفارش به کیف پول ثبت شد|سفارش لغو شد)'

export const domainOrderNotice = {
  kind: domainTaskNotice.kind,
  path: domainTaskNotice.path,
  received: {
    title: 'سفارش دامنه ثبت شد',
    key: '^domain:([1-9][0-9]*):received$',
    body: `^${domainLabelPattern} در حال (ثبت|انتقال) است\\. پس از تکمیل اطلاع می‌دهیم\\.$`,
  },
  active: {
    title: 'دامنهٔ شما فعال شد',
    key: '^domain:([1-9][0-9]*):active$',
    body: `^${domainLabelPattern} ثبت شد و تا [۰-۹]+ [^\\s<>]+ [۰-۹]+ اعتبار دارد\\.$`,
    english: `^${domainLabelPattern} is active and valid until ${datePattern}\\.$`,
  },
  cancelled: {
    title: 'سفارش دامنه لغو شد',
    key: '^domain:([1-9][0-9]*):cancelled$',
    body: `^${domainLabelPattern} ثبت نشد(?:: (.+))?\\. ${cancelTail}\\.$`,
  },
} as const

type Copies = readonly [
  received: string, registration: string, transfer: string, active: string, expires: string,
  cancelled: string, closed: string, refund: string,
]
const copies: Record<TranslationLocale, Copies> = {
  en: ['Domain order received', 'The registration of {domain} is in progress. We’ll let you know when it’s complete.', 'The transfer of {domain} is in progress. We’ll let you know when it’s complete.', 'Your domain is active', '{domain} is active and valid until {date}.', 'Domain order canceled', 'The order for {domain} was canceled.', 'The refund was credited to your wallet.'],
  ar: ['تم استلام طلب النطاق', 'يجري تسجيل {domain}. سنخبرك عند اكتماله.', 'يجري نقل {domain}. سنخبرك عند اكتماله.', 'نطاقك نشط', 'النطاق {domain} نشط وصالح حتى {date}.', 'تم إلغاء طلب النطاق', 'أُلغي طلب النطاق {domain}.', 'أُضيف المبلغ المسترد إلى محفظتك.'],
  tr: ['Alan adı siparişi alındı', '{domain} kaydediliyor. Tamamlandığında haber vereceğiz.', '{domain} aktarılıyor. Tamamlandığında haber vereceğiz.', 'Alan adınız etkin', '{domain} etkin ve {date} tarihine kadar geçerli.', 'Alan adı siparişi iptal edildi', '{domain} siparişi iptal edildi.', 'İade tutarı cüzdanınıza yatırıldı.'],
  de: ['Domainbestellung eingegangen', '{domain} wird registriert. Wir informieren Sie nach Abschluss.', '{domain} wird übertragen. Wir informieren Sie nach Abschluss.', 'Ihre Domain ist aktiv', '{domain} ist aktiv und bis zum {date} gültig.', 'Domainbestellung storniert', 'Die Bestellung für {domain} wurde storniert.', 'Die Erstattung wurde Ihrem Wallet gutgeschrieben.'],
  fr: ['Commande de domaine reçue', 'L’enregistrement de {domain} est en cours. Nous vous informerons dès qu’il sera terminé.', 'Le transfert de {domain} est en cours. Nous vous informerons dès qu’il sera terminé.', 'Votre domaine est actif', '{domain} est actif et valide jusqu’au {date}.', 'Commande de domaine annulée', 'La commande de {domain} a été annulée.', 'Le remboursement a été crédité sur votre portefeuille.'],
  es: ['Pedido de dominio recibido', 'El registro de {domain} está en curso. Te avisaremos al finalizar.', 'La transferencia de {domain} está en curso. Te avisaremos al finalizar.', 'Tu dominio está activo', '{domain} está activo y es válido hasta el {date}.', 'Pedido de dominio cancelado', 'Se canceló el pedido de {domain}.', 'El reembolso se abonó en tu billetera.'],
  it: ['Ordine del dominio ricevuto', 'La registrazione di {domain} è in corso. Ti avviseremo al termine.', 'Il trasferimento di {domain} è in corso. Ti avviseremo al termine.', 'Il tuo dominio è attivo', '{domain} è attivo e valido fino al {date}.', 'Ordine del dominio annullato', 'L’ordine per {domain} è stato annullato.', 'Il rimborso è stato accreditato sul tuo portafoglio.'],
  pt: ['Pedido de domínio recebido', 'O registro de {domain} está em andamento. Avisaremos quando for concluído.', 'A transferência de {domain} está em andamento. Avisaremos quando for concluída.', 'Seu domínio está ativo', '{domain} está ativo e válido até {date}.', 'Pedido de domínio cancelado', 'O pedido de {domain} foi cancelado.', 'O reembolso foi creditado na sua carteira.'],
  ru: ['Заказ домена получен', 'Идёт регистрация {domain}. Мы сообщим о завершении.', 'Идёт перенос {domain}. Мы сообщим о завершении.', 'Ваш домен активен', '{domain} активен и действителен до {date}.', 'Заказ домена отменён', 'Заказ на {domain} отменён.', 'Возврат зачислен на ваш кошелёк.'],
  uk: ['Замовлення домену отримано', 'Триває реєстрація {domain}. Ми повідомимо про завершення.', 'Триває перенесення {domain}. Ми повідомимо про завершення.', 'Ваш домен активний', '{domain} активний і дійсний до {date}.', 'Замовлення домену скасовано', 'Замовлення на {domain} скасовано.', 'Кошти повернуто на ваш гаманець.'],
  nl: ['Domeinbestelling ontvangen', 'De registratie van {domain} loopt. We melden het zodra die klaar is.', 'De overdracht van {domain} loopt. We melden het zodra die klaar is.', 'Je domein is actief', '{domain} is actief en geldig tot {date}.', 'Domeinbestelling geannuleerd', 'De bestelling voor {domain} is geannuleerd.', 'De terugbetaling is bijgeschreven in je portemonnee.'],
  sv: ['Domänbeställning mottagen', 'Registreringen av {domain} pågår. Vi meddelar dig när den är klar.', 'Överföringen av {domain} pågår. Vi meddelar dig när den är klar.', 'Din domän är aktiv', '{domain} är aktiv och giltig till {date}.', 'Domänbeställningen avbröts', 'Beställningen av {domain} avbröts.', 'Återbetalningen krediterades din plånbok.'],
  pl: ['Zamówienie domeny otrzymane', 'Trwa rejestracja {domain}. Powiadomimy Cię po jej zakończeniu.', 'Trwa przenoszenie {domain}. Powiadomimy Cię po jego zakończeniu.', 'Twoja domena jest aktywna', '{domain} jest aktywna i ważna do {date}.', 'Zamówienie domeny anulowane', 'Anulowano zamówienie na {domain}.', 'Zwrot został zaksięgowany w Twoim portfelu.'],
  hi: ['डोमेन का ऑर्डर मिला', '{domain} का पंजीकरण चल रहा है। पूरा होने पर हम आपको सूचित करेंगे।', '{domain} का स्थानांतरण चल रहा है। पूरा होने पर हम आपको सूचित करेंगे।', 'आपका डोमेन सक्रिय है', '{domain} सक्रिय है और {date} तक मान्य है।', 'डोमेन का ऑर्डर रद्द हुआ', '{domain} का ऑर्डर रद्द कर दिया गया।', 'रिफ़ंड आपके वॉलेट में जमा कर दिया गया है।'],
  ur: ['ڈومین کا آرڈر موصول ہو گیا', '{domain} کی رجسٹریشن جاری ہے۔ مکمل ہونے پر ہم آپ کو اطلاع دیں گے۔', '{domain} کی منتقلی جاری ہے۔ مکمل ہونے پر ہم آپ کو اطلاع دیں گے۔', 'آپ کا ڈومین فعال ہے', '{domain} فعال ہے اور {date} تک درست ہے۔', 'ڈومین کا آرڈر منسوخ ہو گیا', '{domain} کا آرڈر منسوخ کر دیا گیا۔', 'واپسی کی رقم آپ کے والیٹ میں جمع ہو گئی۔'],
  bn: ['ডোমেইনের অর্ডার পাওয়া গেছে', '{domain} নিবন্ধনের কাজ চলছে। শেষ হলে আমরা জানাব।', '{domain} স্থানান্তরের কাজ চলছে। শেষ হলে আমরা জানাব।', 'আপনার ডোমেইন সক্রিয়', '{domain} সক্রিয় এবং {date} পর্যন্ত বৈধ।', 'ডোমেইনের অর্ডার বাতিল হয়েছে', '{domain} এর অর্ডার বাতিল হয়েছে।', 'ফেরতের টাকা আপনার ওয়ালেটে জমা হয়েছে।'],
  ja: ['ドメインの注文を受け付けました', '{domain} の登録手続き中です。完了後にお知らせします。', '{domain} の移管手続き中です。完了後にお知らせします。', 'ドメインが有効になりました', '{domain} は有効で、有効期限は {date} です。', 'ドメインの注文がキャンセルされました', '{domain} の注文がキャンセルされました。', '返金額はウォレットに入金されました。'],
  ko: ['도메인 주문이 접수되었습니다', '{domain} 등록을 진행하고 있습니다. 완료되면 알려드리겠습니다.', '{domain} 이전을 진행하고 있습니다. 완료되면 알려드리겠습니다.', '도메인이 활성화되었습니다', '{domain} 도메인은 활성 상태이며 {date}까지 유효합니다.', '도메인 주문이 취소되었습니다', '{domain} 주문이 취소되었습니다.', '환불금이 지갑에 입금되었습니다.'],
  'zh-cn': ['已收到域名订单', '正在注册 {domain}，完成后会通知您。', '正在转移 {domain}，完成后会通知您。', '您的域名已启用', '{domain} 已启用，有效期至 {date}。', '域名订单已取消', '{domain} 的订单已取消。', '退款已退回您的钱包。'],
  'zh-tw': ['已收到網域訂單', '正在註冊 {domain}，完成後會通知您。', '正在移轉 {domain}，完成後會通知您。', '您的網域已啟用', '{domain} 已啟用，有效期限至 {date}。', '網域訂單已取消', '{domain} 的訂單已取消。', '退款已退回您的錢包。'],
  az: ['Domen sifarişi qəbul edildi', '{domain} qeydiyyatdan keçirilir. Bitdikdə sizə xəbər verəcəyik.', '{domain} köçürülür. Bitdikdə sizə xəbər verəcəyik.', 'Domeniniz aktivdir', '{domain} aktivdir və {date} tarixinədək qüvvədədir.', 'Domen sifarişi ləğv edildi', '{domain} sifarişi ləğv edildi.', 'Geri ödəniş cüzdanınıza köçürüldü.'],
  id: ['Pesanan domain diterima', 'Pendaftaran {domain} sedang diproses. Kami akan memberi tahu Anda setelah selesai.', 'Transfer {domain} sedang diproses. Kami akan memberi tahu Anda setelah selesai.', 'Domain Anda aktif', '{domain} aktif dan berlaku hingga {date}.', 'Pesanan domain dibatalkan', 'Pesanan untuk {domain} dibatalkan.', 'Dana pengembalian telah masuk ke saldo dompet Anda.'],
  he: ['הזמנת הדומיין התקבלה', 'הרישום של {domain} מתבצע. נעדכן אותך בסיום.', 'ההעברה של {domain} מתבצעת. נעדכן אותך בסיום.', 'הדומיין שלך פעיל', '{domain} פעיל ובתוקף עד {date}.', 'הזמנת הדומיין בוטלה', 'ההזמנה עבור {domain} בוטלה.', 'ההחזר זוכה בארנק שלך.'],
  ckb: ['داواکاری دۆمەین وەرگیرا', 'تۆمارکردنی {domain} بەردەوامە. کاتێک تەواو بوو ئاگادارت دەکەینەوە.', 'گواستنەوەی {domain} بەردەوامە. کاتێک تەواو بوو ئاگادارت دەکەینەوە.', 'دۆمەینەکەت چالاکە', '{domain} چالاکە و تا {date} بەردەوامە.', 'داواکاری دۆمەین هەڵوەشایەوە', 'داواکاری {domain} هەڵوەشایەوە.', 'پارەکە بۆ جزدانەکەت گەڕێندرایەوە.'],
  ps: ['د ډومېن فرمایش ترلاسه شو', 'د {domain} ثبت روان دی. له بشپړېدو وروسته به خبر درکړو.', 'د {domain} لېږد روان دی. له بشپړېدو وروسته به خبر درکړو.', 'ستاسو ډومېن فعال دی', '{domain} فعال دی او تر {date} پورې اعتبار لري.', 'د ډومېن فرمایش لغوه شو', 'د {domain} فرمایش لغوه شو.', 'بېرته ورکړل شوې پیسې ستاسو والټ ته واچول شوې.'],
}

type Notice = { kind: string; href: string; dedupeKey?: string | null; titleFa: string; bodyFa: string; bodyEn: string }
type Stage = 'received' | 'active' | 'cancelled'
const patterns = {
  received: { key: new RegExp(domainOrderNotice.received.key), body: new RegExp(domainOrderNotice.received.body) },
  active: { key: new RegExp(domainOrderNotice.active.key), body: new RegExp(domainOrderNotice.active.body) },
  cancelled: { key: new RegExp(domainOrderNotice.cancelled.key), body: new RegExp(domainOrderNotice.cancelled.body, 's') },
}
const activeDate = new RegExp(domainOrderNotice.active.english)
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const legacyRefund = 'مبلغ به کیف پول شما برگشت'
const confirmedRefund = 'بازپرداخت سفارش به کیف پول ثبت شد'

function matchNotice(row: Notice, stage: Stage) {
  if (row.kind !== domainOrderNotice.kind || row.titleFa !== domainOrderNotice[stage].title || !row.dedupeKey) return null
  const key = patterns[stage].key.exec(row.dedupeKey)
  if (!key || key[0] !== row.dedupeKey || row.href !== domainOrderNotice.path + key[1]) return null
  const body = patterns[stage].body.exec(row.bodyFa)
  return body?.[0] === row.bodyFa ? { id: Number(key[1]), domain: body[1], value: body[2], suffix: body[3] } : null
}

export function legacyDomainCancellation(row: Notice) {
  const match = matchNotice(row, 'cancelled')
  if (!match || match.suffix !== legacyRefund || !Number.isInteger(match.id) || match.id > 2_147_483_647) return null
  return { id: match.id, domain: match.domain, reason: match.value || '' }
}

export function domainCancellationNoticeSource(domain: string, reason: string, refunded: boolean) {
  const [,,,,, titleEn, closed, refund] = copies.en
  return {
    titleFa: domainOrderNotice.cancelled.title, titleEn,
    bodyFa: `${domain} ثبت نشد${reason ? `: ${reason}` : ''}. ${refunded ? confirmedRefund : 'سفارش لغو شد'}.`,
    bodyEn: closed.replace('{domain}', () => domain) + (refunded ? ' ' + refund : '') + (reason ? ' · ' + reason : ''),
  }
}

export function domainOrderNoticeCopy(row: Notice, locale: TranslationLocale) {
  const [received, register, transfer, active, expires, cancelled, closed, refund] = copies[locale]
  const lang = languageTag(locale)
  const pending = matchNotice(row, 'received')
  if (pending) {
    const body = (pending.value === 'انتقال' ? transfer : register).replace('{domain}', () => pending.domain)
    return { title: received, body, lang }
  }
  const live = matchNotice(row, 'active')
  if (live) {
    const date = activeDate.exec(row.bodyEn)
    if (!date || date[0] !== row.bodyEn || date[1] !== live.domain) return undefined
    const [day, month, fullYear] = date[2].split(' ')
    const value = new Date(Date.UTC(Number(fullYear), months.indexOf(month), Number(day)))
    if (Number.isNaN(value.getTime())) return undefined
    const formatted = new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(value)
    const body = expires.replace(/\{domain\}|\{date\}/g, piece => piece === '{domain}' ? live.domain : formatted)
    return { title: active, body, lang }
  }
  const order = matchNotice(row, 'cancelled')
  if (!order) return undefined
  const body = closed.replace('{domain}', () => order.domain) + (order.suffix === confirmedRefund ? ' ' + refund : '')
  return { title: cancelled, body, lang, note: order.value }
}
