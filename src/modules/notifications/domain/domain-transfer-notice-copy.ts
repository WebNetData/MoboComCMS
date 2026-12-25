import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { domainLabelPattern, domainTaskNotice } from './domain-notice-envelope'

const legacyDone = 'کد در صفحهٔ دامنه قابل مشاهده است'
const saved = 'کد در زمان بستن درخواست ثبت شد'
const noCode = 'برای این درخواست کدی ثبت نشد'
const title = 'درخواست کد انتقال دامنه بسته شد'
const intro = 'درخواست کد انتقال برای '

export const domainTransferNotice = {
  ...domainTaskNotice,
  title,
  legacyTitle: 'درخواست دامنه انجام شد',
  body: '^' + intro + domainLabelPattern + ' انجام شد\\. (' + saved + '|' + noCode + ')\\.$',
  legacyBody: '^' + intro + domainLabelPattern + ' انجام شد\\.(?: (' + legacyDone + ')\\.)?$',
} as const

type Copy = readonly [title: string, saved: string, closed: string]
const copies: Record<TranslationLocale | 'fa', Copy> = {
  fa: [title, 'کد انتقال {domain} هنگام بستن درخواست ثبت شد. وضعیت و کد را در صفحهٔ دامنه بررسی کنید.', 'درخواست کد انتقال {domain} بسته شد و کدی برای آن ثبت نشد.'],
  en: ['Domain transfer code request closed', 'A transfer code for {domain} was saved when this request was closed. Check the domain page for the current status.', 'The transfer code request for {domain} was closed without saving a code.'],
  ar: ['أُغلق طلب رمز نقل النطاق', 'حُفظ رمز نقل لـ {domain} عند إغلاق هذا الطلب. تحقق من الحالة الحالية في صفحة النطاق.', 'أُغلق طلب رمز النقل لـ {domain} دون حفظ رمز.'],
  tr: ['Alan adı aktarım kodu isteği kapatıldı', 'İstek kapatılırken {domain} için bir aktarım kodu kaydedildi. Güncel durumu alan adı sayfasından kontrol edin.', '{domain} aktarım kodu isteği kod kaydedilmeden kapatıldı.'],
  de: ['Anfrage für Domain-Transfercode geschlossen', 'Beim Schließen wurde ein Transfercode für {domain} gespeichert. Prüfen Sie den aktuellen Status auf der Domainseite.', 'Die Transfercode-Anfrage für {domain} wurde ohne gespeicherten Code geschlossen.'],
  fr: ['Demande de code de transfert clôturée', 'Un code de transfert pour {domain} a été enregistré à la clôture de la demande. Consultez la page du domaine pour connaître le statut actuel.', 'La demande de code de transfert pour {domain} a été clôturée sans enregistrement de code.'],
  es: ['Solicitud de código de transferencia cerrada', 'Al cerrar la solicitud se guardó un código de transferencia para {domain}. Consulta el estado actual en la página del dominio.', 'La solicitud de código de transferencia para {domain} se cerró sin guardar un código.'],
  it: ['Richiesta di codice di trasferimento chiusa', 'Alla chiusura della richiesta è stato salvato un codice di trasferimento per {domain}. Controlla lo stato attuale nella pagina del dominio.', 'La richiesta di codice per il trasferimento di {domain} è stata chiusa senza salvare un codice.'],
  pt: ['Pedido de código de transferência encerrado', 'Foi guardado um código de transferência para {domain} ao encerrar o pedido. Consulte o estado atual na página do domínio.', 'O pedido de código de transferência para {domain} foi encerrado sem guardar um código.'],
  ru: ['Запрос кода переноса домена закрыт', 'При закрытии запроса для {domain} был сохранён код переноса. Текущее состояние можно проверить на странице домена.', 'Запрос кода переноса для {domain} закрыт без сохранения кода.'],
  uk: ['Запит на код перенесення домену закрито', 'Під час закриття запиту для {domain} збережено код перенесення. Перевірте поточний стан на сторінці домену.', 'Запит на код перенесення для {domain} закрито без збереження коду.'],
  nl: ['Aanvraag voor domeinverhuiscode gesloten', 'Bij het sluiten van de aanvraag is voor {domain} een verhuiscode opgeslagen. Bekijk de actuele status op de domeinpagina.', 'De aanvraag voor een verhuiscode voor {domain} is gesloten zonder een code op te slaan.'],
  sv: ['Begäran om domänens flyttkod stängdes', 'En flyttkod för {domain} sparades när begäran stängdes. Kontrollera aktuell status på domänsidan.', 'Begäran om flyttkod för {domain} stängdes utan att en kod sparades.'],
  pl: ['Zamknięto wniosek o kod transferu domeny', 'Przy zamknięciu wniosku zapisano kod transferu dla {domain}. Sprawdź aktualny stan na stronie domeny.', 'Wniosek o kod transferu dla {domain} zamknięto bez zapisania kodu.'],
  hi: ['डोमेन ट्रांसफ़र कोड का अनुरोध बंद हुआ', 'अनुरोध बंद करते समय {domain} के लिए ट्रांसफ़र कोड सहेजा गया था। वर्तमान स्थिति डोमेन पेज पर देखें।', '{domain} के ट्रांसफ़र कोड का अनुरोध बिना कोड सहेजे बंद कर दिया गया।'],
  ur: ['ڈومین منتقلی کوڈ کی درخواست بند ہو گئی', 'درخواست بند کرتے وقت {domain} کے لیے منتقلی کوڈ محفوظ کیا گیا۔ موجودہ حالت ڈومین کے صفحے پر دیکھیں۔', '{domain} کے منتقلی کوڈ کی درخواست کوئی کوڈ محفوظ کیے بغیر بند کر دی گئی۔'],
  bn: ['ডোমেন স্থানান্তর কোডের অনুরোধ বন্ধ হয়েছে', 'অনুরোধ বন্ধ করার সময় {domain}-এর জন্য একটি স্থানান্তর কোড সংরক্ষণ করা হয়েছিল। বর্তমান অবস্থা ডোমেনের পৃষ্ঠায় দেখুন।', '{domain}-এর স্থানান্তর কোডের অনুরোধ কোনো কোড সংরক্ষণ না করেই বন্ধ হয়েছে।'],
  ja: ['ドメイン移管コードの依頼が終了しました', '依頼の終了時に {domain} の移管コードが保存されました。現在の状況はドメインページで確認してください。', '{domain} の移管コードの依頼は、コードを保存せずに終了しました。'],
  ko: ['도메인 이전 코드 요청이 종료되었습니다', '요청이 종료될 때 {domain}의 이전 코드가 저장되었습니다. 현재 상태는 도메인 페이지에서 확인하세요.', '이전 코드가 저장되지 않은 채 {domain}의 이전 코드 요청이 종료되었습니다.'],
  'zh-cn': ['域名转移码请求已关闭', '关闭请求时已保存 {domain} 的转移码。请在域名页面查看当前状态。', '{domain} 的转移码请求已关闭，未保存转移码。'],
  'zh-tw': ['網域移轉碼請求已關閉', '關閉請求時已儲存 {domain} 的移轉碼。請在網域頁面查看目前狀態。', '{domain} 的移轉碼請求已關閉，未儲存移轉碼。'],
  az: ['Domen köçürmə kodu sorğusu bağlandı', 'Sorğu bağlanarkən {domain} üçün köçürmə kodu saxlanıldı. Cari vəziyyəti domen səhifəsində yoxlayın.', '{domain} üçün köçürmə kodu sorğusu kod saxlanılmadan bağlandı.'],
  id: ['Permintaan kode transfer domain ditutup', 'Kode transfer untuk {domain} disimpan saat permintaan ditutup. Periksa status terkini di halaman domain.', 'Permintaan kode transfer untuk {domain} ditutup tanpa menyimpan kode.'],
  he: ['הבקשה לקוד העברת דומיין נסגרה', 'בעת סגירת הבקשה נשמר קוד העברה עבור {domain}. בדקו את המצב הנוכחי בדף הדומיין.', 'הבקשה לקוד העברה עבור {domain} נסגרה בלי לשמור קוד.'],
  ckb: ['داواکاری کۆدی گواستنەوەی دۆمەین داخرا', 'لە کاتی داخستنی داواکاری، کۆدی گواستنەوە بۆ {domain} پاشەکەوت کرا. دۆخی ئێستا لە پەڕەی دۆمەین ببینە.', 'داواکاری کۆدی گواستنەوە بۆ {domain} بەبێ پاشەکەوتکردنی کۆد داخرا.'],
  ps: ['د ډومېن د لېږد کوډ غوښتنه وتړل شوه', 'د غوښتنې د تړلو پر مهال د {domain} د لېږد کوډ خوندي شو. اوسنی حالت د ډومېن په پاڼه کې وګورئ.', 'د {domain} د لېږد کوډ غوښتنه د کوډ له خوندي کولو پرته وتړل شوه.'],
}

type Notice = { kind: string; href: string; dedupeKey?: string | null; titleFa: string; bodyFa: string }
const body = new RegExp(domainTransferNotice.body)
const legacyBody = new RegExp(domainTransferNotice.legacyBody)
const key = new RegExp(domainTransferNotice.key)

export function domainTransferNoticeSource(domain: string, recorded: boolean) {
  const [titleEn, recordedEn, closedEn] = copies.en
  return {
    titleFa: title, titleEn,
    bodyFa: intro + domain + ' انجام شد. ' + (recorded ? saved : noCode) + '.',
    bodyEn: (recorded ? recordedEn : closedEn).replace('{domain}', () => domain),
  }
}

export function domainTransferNoticeCopy(row: Notice, locale: TranslationLocale | 'fa') {
  if (row.kind !== domainTransferNotice.kind || !row.dedupeKey) return undefined
  const match = key.exec(row.dedupeKey)
  if (!match || match[0] !== row.dedupeKey || row.href !== domainTransferNotice.path + match[1]) return undefined
  const pattern = row.titleFa === title ? body : row.titleFa === domainTransferNotice.legacyTitle ? legacyBody : null
  const phrase = pattern?.exec(row.bodyFa)
  if (!phrase || phrase[0] !== row.bodyFa) return undefined
  const [heading, recorded, closed] = copies[locale]
  return {
    title: heading,
    body: (phrase[2] === saved || phrase[2] === legacyDone ? recorded : closed).replace('{domain}', () => phrase[1]),
    lang: languageTag(locale),
  }
}
