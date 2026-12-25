import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { domainEnglishDate, domainLabelPattern, domainTaskNotice, formatDomainNoticeDate } from './domain-notice-envelope'

const id = '[1-9][0-9]{0,9}'
const term = '[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z'
const balance = 'موجودی کیف پول کافی نبود'

export const domainRenewalNotice = {
  ...domainTaskNotice,
  pending: {
    title: 'تمدید دامنه در انتظار ثبت است',
    key: '^domain:(' + id + '):renewed:' + id + '$',
    body: '^سررسید ' + domainLabelPattern + ' در موبوکام تا [۰-۹]+ [^\\s<>]+ [۰-۹]+ به‌روزرسانی شد\\. ثبت تمدید در رجیستری در انتظار تأیید است\\.$',
    english: '^The local expiry for ' + domainLabelPattern + ' is now ' + domainEnglishDate + '\\. Registry renewal is awaiting confirmation\\.$',
  },
  confirmed: {
    title: 'درخواست دامنه انجام شد',
    key: '^domain:(' + id + '):task:' + id + '$',
    body: '^تمدید [۱-۹][۰-۹]* ساله در رجیستری برای ' + domainLabelPattern + ' انجام شد\\.(?: (.{1,250}.{0,250}))?$',
  },
  failed: {
    title: 'تمدید خودکار دامنه انجام نشد',
    key: '^domain:(' + id + '):renew-failed:' + term + '$',
    body: '^' + domainLabelPattern + ': (' + balance + '|پرداخت از کیف پول تکمیل نشد)\\. کیف پول را (?:شارژ|بررسی) کنید یا دستی تمدید کنید\\.$',
  },
} as const

type Copy = readonly [
  pendingTitle: string, pendingBody: string, confirmedTitle: string, confirmedBody: string,
  failedTitle: string, failedBody: string, lowBalanceBody: string,
]

const copies: Record<TranslationLocale, Copy> = {
  en: ['Domain renewal awaiting confirmation', 'The expiry for {domain} in MoboCom is now {date}. Registry confirmation is pending.', 'Domain renewal confirmed', 'Staff confirmed that the renewal of {domain} was recorded at the registry.', 'Automatic domain renewal failed', 'Wallet payment for {domain} did not complete. Check your wallet or renew manually.', 'The wallet balance was too low to renew {domain}. Add funds or renew manually.'],
  ar: ['تجديد النطاق بانتظار التأكيد', 'تاريخ انتهاء {domain} في موبوكام هو الآن {date}. تأكيد السجل قيد الانتظار.', 'تم تأكيد تجديد النطاق', 'أكد الفريق تسجيل تجديد {domain} لدى السجل.', 'تعذر تجديد النطاق تلقائيًا', 'لم يكتمل الدفع من المحفظة لتجديد {domain}. راجع محفظتك أو جدّد يدويًا.', 'رصيد المحفظة غير كافٍ لتجديد {domain}. أضف رصيدًا أو جدّد يدويًا.'],
  tr: ['Alan adı yenilemesi onay bekliyor', '{domain} için MoboCom’daki bitiş tarihi artık {date}. Sicil onayı bekleniyor.', 'Alan adı yenilemesi onaylandı', 'Ekip, {domain} yenilemesinin sicile işlendiğini doğruladı.', 'Otomatik alan adı yenilemesi başarısız', '{domain} için cüzdan ödemesi tamamlanmadı. Cüzdanınızı kontrol edin veya elle yenileyin.', 'Cüzdan bakiyesi {domain} yenilemesi için yetersiz. Bakiye ekleyin veya elle yenileyin.'],
  de: ['Domainverlängerung wartet auf Bestätigung', 'Das Ablaufdatum für {domain} in MoboCom ist jetzt der {date}. Die Bestätigung der Registrierungsstelle steht aus.', 'Domainverlängerung bestätigt', 'Das Team hat bestätigt, dass die Verlängerung von {domain} bei der Registrierungsstelle eingetragen wurde.', 'Automatische Domainverlängerung fehlgeschlagen', 'Die Zahlung aus dem Guthaben für {domain} wurde nicht abgeschlossen. Prüfen Sie Ihr Guthaben oder verlängern Sie manuell.', 'Das Guthaben reichte nicht für die Verlängerung von {domain}. Laden Sie Guthaben auf oder verlängern Sie manuell.'],
  fr: ['Renouvellement du domaine en attente de confirmation', 'La date d’expiration de {domain} dans MoboCom est désormais le {date}. La confirmation du registre est en attente.', 'Renouvellement du domaine confirmé', 'L’équipe a confirmé l’enregistrement du renouvellement de {domain} auprès du registre.', 'Échec du renouvellement automatique du domaine', 'Le paiement de {domain} depuis le portefeuille n’a pas abouti. Vérifiez votre portefeuille ou renouvelez manuellement.', 'Le solde du portefeuille était insuffisant pour renouveler {domain}. Ajoutez des fonds ou renouvelez manuellement.'],
  es: ['Renovación del dominio pendiente de confirmación', 'La fecha de vencimiento de {domain} en MoboCom es ahora el {date}. Falta la confirmación del registro.', 'Renovación del dominio confirmada', 'El equipo confirmó que la renovación de {domain} quedó anotada en el registro.', 'No se pudo renovar automáticamente el dominio', 'No se completó el pago de {domain} con el monedero. Revisa tu monedero o renueva manualmente.', 'El saldo del monedero no alcanzó para renovar {domain}. Añade fondos o renueva manualmente.'],
  it: ['Rinnovo del dominio in attesa di conferma', 'La scadenza di {domain} in MoboCom è ora il {date}. La conferma del registro è in attesa.', 'Rinnovo del dominio confermato', 'Il personale ha confermato che il rinnovo di {domain} è stato registrato.', 'Rinnovo automatico del dominio non riuscito', 'Il pagamento di {domain} dal portafoglio non è andato a buon fine. Controlla il portafoglio o rinnova manualmente.', 'Il saldo del portafoglio non bastava per rinnovare {domain}. Aggiungi fondi o rinnova manualmente.'],
  pt: ['Renovação do domínio a aguardar confirmação', 'A data de expiração de {domain} na MoboCom é agora {date}. Aguarda-se a confirmação do registo.', 'Renovação do domínio confirmada', 'A equipa confirmou que a renovação de {domain} foi registada.', 'Falha na renovação automática do domínio', 'O pagamento de {domain} pela carteira não foi concluído. Consulte a carteira ou renove manualmente.', 'O saldo da carteira foi insuficiente para renovar {domain}. Adicione fundos ou renove manualmente.'],
  ru: ['Продление домена ожидает подтверждения', 'В MoboCom срок действия {domain} теперь истекает {date}. Подтверждение реестра ещё не получено.', 'Продление домена подтверждено', 'Сотрудники подтвердили, что продление {domain} внесено в реестр.', 'Не удалось автоматически продлить домен', 'Оплата {domain} из кошелька не завершена. Проверьте кошелёк или продлите домен вручную.', 'На кошельке не хватило средств для продления {domain}. Пополните его или продлите домен вручную.'],
  uk: ['Продовження домену очікує підтвердження', 'У MoboCom термін дії {domain} тепер закінчується {date}. Підтвердження реєстру ще очікується.', 'Продовження домену підтверджено', 'Команда підтвердила, що продовження {domain} внесено до реєстру.', 'Не вдалося автоматично продовжити домен', 'Оплату {domain} з гаманця не завершено. Перевірте гаманець або продовжте домен вручну.', 'На гаманці бракує коштів для продовження {domain}. Поповніть його або продовжте домен вручну.'],
  nl: ['Domeinverlenging wacht op bevestiging', 'De vervaldatum voor {domain} in MoboCom is nu {date}. Bevestiging door het domeinregister is nog in afwachting.', 'Domeinverlenging bevestigd', 'Het team heeft bevestigd dat de verlenging van {domain} in het domeinregister is verwerkt.', 'Automatische domeinverlenging mislukt', 'De betaling voor {domain} uit je tegoed is niet afgerond. Controleer je tegoed of verleng handmatig.', 'Je tegoed was te laag om {domain} te verlengen. Vul het tegoed aan of verleng handmatig.'],
  sv: ['Domänförnyelsen väntar på bekräftelse', 'Utgångsdatumet för {domain} i MoboCom är nu {date}. Vi väntar på bekräftelse från registret.', 'Domänförnyelse bekräftad', 'Personalen bekräftade att förnyelsen av {domain} har registrerats.', 'Automatisk domänförnyelse misslyckades', 'Betalningen för {domain} från plånboken slutfördes inte. Kontrollera plånboken eller förnya manuellt.', 'Saldot räckte inte för att förnya {domain}. Fyll på saldot eller förnya manuellt.'],
  pl: ['Odnowienie domeny oczekuje na potwierdzenie', 'Data wygaśnięcia {domain} w MoboCom to teraz {date}. Nadal oczekujemy na potwierdzenie z rejestru.', 'Odnowienie domeny potwierdzone', 'Zespół potwierdził wpisanie odnowienia {domain} do rejestru.', 'Automatyczne odnowienie domeny nie powiodło się', 'Płatność za {domain} z portfela nie została zakończona. Sprawdź portfel lub odnów domenę ręcznie.', 'Saldo portfela było za niskie, aby odnowić {domain}. Doładuj portfel lub odnów domenę ręcznie.'],
  hi: ['डोमेन नवीनीकरण की पुष्टि बाकी है', 'MoboCom में {domain} की समाप्ति तिथि अब {date} है। रजिस्ट्री की पुष्टि बाकी है।', 'डोमेन नवीनीकरण की पुष्टि हुई', 'टीम ने पुष्टि की कि {domain} का नवीनीकरण रजिस्ट्री में दर्ज है।', 'डोमेन का स्वचालित नवीनीकरण विफल रहा', '{domain} का वॉलेट भुगतान पूरा नहीं हुआ। वॉलेट देखें या स्वयं नवीनीकरण करें।', '{domain} के नवीनीकरण के लिए वॉलेट में पर्याप्त राशि नहीं थी। राशि जोड़ें या स्वयं नवीनीकरण करें।'],
  ur: ['ڈومین کی تجدید تصدیق کی منتظر ہے', 'موبوکام میں {domain} کی میعاد اب {date} تک ہے۔ رجسٹری کی تصدیق باقی ہے۔', 'ڈومین کی تجدید کی تصدیق ہو گئی', 'عملے نے تصدیق کی ہے کہ {domain} کی تجدید رجسٹری میں درج ہو گئی ہے۔', 'ڈومین کی خودکار تجدید ناکام رہی', '{domain} کی ادائیگی بٹوے سے مکمل نہیں ہوئی۔ اپنا بٹوا دیکھیں یا دستی طور پر تجدید کریں۔', '{domain} کی تجدید کے لیے بٹوے میں کافی رقم نہیں تھی۔ رقم شامل کریں یا دستی طور پر تجدید کریں۔'],
  bn: ['ডোমেন নবায়ন নিশ্চিতকরণের অপেক্ষায়', 'MoboCom-এ {domain}-এর মেয়াদ শেষের তারিখ এখন {date}। রেজিস্ট্রির নিশ্চিতকরণ বাকি।', 'ডোমেন নবায়ন নিশ্চিত হয়েছে', 'কর্মীরা নিশ্চিত করেছেন যে {domain}-এর নবায়ন রেজিস্ট্রিতে নথিভুক্ত হয়েছে।', 'ডোমেন স্বয়ংক্রিয়ভাবে নবায়ন করা যায়নি', '{domain}-এর জন্য ওয়ালেট থেকে পেমেন্ট সম্পন্ন হয়নি। ওয়ালেট দেখুন বা নিজে নবায়ন করুন।', '{domain} নবায়নের জন্য ওয়ালেটে যথেষ্ট টাকা ছিল না। টাকা যোগ করুন বা নিজে নবায়ন করুন।'],
  ja: ['ドメイン更新は確認待ちです', 'MoboCom上の {domain} の有効期限は {date} です。レジストリの確認を待っています。', 'ドメイン更新が確認されました', '担当者が {domain} の更新がレジストリに登録されたことを確認しました。', 'ドメインの自動更新に失敗しました', '{domain} のウォレット決済が完了しませんでした。ウォレットを確認するか、手動で更新してください。', '{domain} の更新に必要なウォレット残高が不足していました。残高を追加するか、手動で更新してください。'],
  ko: ['도메인 갱신 확인 대기 중', 'MoboCom에서 {domain}의 만료일은 이제 {date}입니다. 등록기관의 확인을 기다리고 있습니다.', '도메인 갱신 확인 완료', '담당자가 {domain}의 갱신이 등록기관에 반영된 것을 확인했습니다.', '도메인 자동 갱신 실패', '{domain}의 지갑 결제가 완료되지 않았습니다. 지갑을 확인하거나 직접 갱신하세요.', '{domain}을 갱신할 지갑 잔액이 부족했습니다. 잔액을 충전하거나 직접 갱신하세요.'],
  'zh-cn': ['域名续费等待确认', '{domain} 在 MoboCom 中的到期日期已更新为 {date}。正在等待注册局确认。', '域名续费已确认', '工作人员已确认 {domain} 的续费已在注册局登记。', '域名自动续费失败', '{domain} 的钱包付款未完成。请检查钱包或手动续费。', '钱包余额不足，无法续费 {domain}。请充值或手动续费。'],
  'zh-tw': ['網域續約等待確認', '{domain} 在 MoboCom 中的到期日期已更新為 {date}。正在等待註冊局確認。', '網域續約已確認', '工作人員已確認 {domain} 的續約已在註冊局登記。', '網域自動續約失敗', '{domain} 的錢包付款未完成。請查看錢包或手動續約。', '錢包餘額不足，無法續約 {domain}。請儲值或手動續約。'],
  az: ['Domen yenilənməsi təsdiq gözləyir', 'MoboCom-da {domain} üçün bitmə tarixi artıq {date} tarixidir. Reyestrin təsdiqi gözlənilir.', 'Domen yenilənməsi təsdiqləndi', 'Komanda {domain} yenilənməsinin reyestrə daxil edildiyini təsdiqlədi.', 'Domenin avtomatik yenilənməsi baş tutmadı', '{domain} üçün pul kisəsindən ödəniş tamamlanmadı. Pul kisəsini yoxlayın və ya əl ilə yeniləyin.', 'Pul kisəsinin balansı {domain} domenini yeniləmək üçün kifayət etmədi. Balansı artırın və ya əl ilə yeniləyin.'],
  id: ['Perpanjangan domain menunggu konfirmasi', 'Tanggal kedaluwarsa {domain} di MoboCom kini {date}. Konfirmasi registri masih ditunggu.', 'Perpanjangan domain dikonfirmasi', 'Tim mengonfirmasi bahwa perpanjangan {domain} sudah tercatat di registri.', 'Perpanjangan otomatis domain gagal', 'Pembayaran dari dompet untuk {domain} tidak selesai. Periksa dompet atau perpanjang secara manual.', 'Saldo dompet tidak cukup untuk memperpanjang {domain}. Tambahkan saldo atau perpanjang secara manual.'],
  he: ['חידוש הדומיין ממתין לאישור', 'תאריך התפוגה של {domain} ב־MoboCom עודכן ל־{date}. האישור ממרשם הדומיינים עדיין ממתין.', 'חידוש הדומיין אושר', 'הצוות אישר שהחידוש של {domain} נרשם במרשם הדומיינים.', 'החידוש האוטומטי של הדומיין נכשל', 'התשלום מהארנק עבור {domain} לא הושלם. בדקו את הארנק או חדשו ידנית.', 'יתרת הארנק לא הספיקה לחידוש {domain}. הוסיפו כסף לארנק או חדשו ידנית.'],
  ckb: ['نوێکردنەوەی دۆمەین چاوەڕێی پشتڕاستکردنەوەیە', 'بەرواری بەسەرچوونی {domain} لە مۆبۆکۆم ئێستا {date}ە. چاوەڕێی پشتڕاستکردنەوەی تۆمارگەین.', 'نوێکردنەوەی دۆمەین پشتڕاست کرایەوە', 'تیم پشتڕاستی کردەوە کە نوێکردنەوەی {domain} لە تۆمارگە تۆمار کراوە.', 'نوێکردنەوەی خۆکاری دۆمەین سەرکەوتوو نەبوو', 'پارەدانی {domain} لە جزدان تەواو نەبوو. جزدانەکەت بپشکنە یان بە دەستی نوێی بکەرەوە.', 'باڵانسی جزدان بۆ نوێکردنەوەی {domain} بەس نەبوو. پارە زیاد بکە یان بە دەستی نوێی بکەرەوە.'],
  ps: ['د ډومېن نوي کول د تایید په تمه دي', 'په موبوکام کې د {domain} د پای نېټه اوس {date} ده. د ثبت ادارې تایید لا پاتې دی.', 'د ډومېن نوي کول تایید شول', 'کارکوونکو تایید کړه چې د {domain} نوي کول د ثبت ادارې کې ثبت شوي دي.', 'د ډومېن اتومات نوي کول ناکام شول', 'د {domain} لپاره له بټوې تادیه بشپړه نه شوه. بټوه وګورئ یا په لاسي ډول یې نوي کړئ.', 'د بټوې پیسې د {domain} نوي کولو لپاره بسنه نه کوله. پیسې ورزیاتې کړئ یا په لاسي ډول یې نوي کړئ.'],
}

type Notice = { kind: string; href: string; dedupeKey?: string | null; titleFa: string; bodyFa: string; bodyEn: string }
const rules = [domainRenewalNotice.pending, domainRenewalNotice.confirmed, domainRenewalNotice.failed]
  .map(rule => ({ title: rule.title, key: new RegExp(rule.key), body: new RegExp(rule.body, 'su') }))
const sourceDate = new RegExp(domainRenewalNotice.pending.english)

export function domainRenewalNoticeCopy(row: Notice, locale: TranslationLocale) {
  if (row.kind !== domainRenewalNotice.kind || !row.dedupeKey) return undefined
  const rule = rules.find(item => item.title === row.titleFa)
  const key = rule?.key.exec(row.dedupeKey)
  const body = rule?.body.exec(row.bodyFa)
  if (!key || key[0] !== row.dedupeKey || row.href !== domainRenewalNotice.path + key[1] || !body || body[0] !== row.bodyFa) return undefined

  const [pendingTitle, pendingBody, confirmedTitle, confirmedBody, failedTitle, failedBody, lowBalanceBody] = copies[locale]
  const lang = languageTag(locale)
  const [, domain, detail] = body
  if (row.titleFa === domainRenewalNotice.pending.title) {
    const date = sourceDate.exec(row.bodyEn)
    if (!date || date[0] !== row.bodyEn || date[1] !== domain) return undefined
    const formatted = formatDomainNoticeDate(date[2], lang)
    if (!formatted) return undefined
    return { title: pendingTitle, body: pendingBody.replace(/\{domain\}|\{date\}/g, piece => piece === '{domain}' ? domain : formatted), lang }
  }
  if (row.titleFa === domainRenewalNotice.confirmed.title) {
    return { title: confirmedTitle, body: confirmedBody.replace('{domain}', () => domain), lang, note: detail }
  }
  return { title: failedTitle, body: (detail === balance ? lowBalanceBody : failedBody).replace('{domain}', () => domain), lang }
}
