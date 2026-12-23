import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'

type TrashLocale = Exclude<TranslationLocale, 'en'>
const sources = [
  ['post', 'journal', '/admin/posts'],
  ['games', 'games', '/admin/games/titles'],
  ['software', 'software', '/admin/software/titles'],
  ['cinema-titles', 'cinema', '/admin/cinema/titles'],
  ['music-albums', 'music', '/admin/music/library'],
  ['music-tracks', 'music', '/admin/music/library'],
  ['prompts', 'prompt-master', '/admin/prompts'],
] as const
const id = '[1-9][0-9]{0,9}'
const timestamp = '[0-9]{1,16}'
const outcomes = [
  { decision: 'restored', title: 'درخواست حذف شما پذیرفته نشد', body: '^«(.+)» از سطل زباله برگشت و دوباره همان‌طور که بود در دسترس است\\.$' },
  { decision: 'deleted', title: 'مطلب شما حذف شد', body: '^درخواست حذف «(.+)» تأیید و برای همیشه حذف شد\\.$' },
] as const

export const trashDecisionNotice = {
  kind: 'TRASH_DECISION',
  templates: sources.flatMap(([kind, module, path]) => outcomes.map((outcome, index) => ({
    module, ...outcome, index,
    key: `^trash:${kind}:${id}:${timestamp}:${outcome.decision}$`,
    path: kind === 'prompts' && outcome.decision === 'restored' ? `^${path}\\?edit=${id}$` : `^${path}$`,
    bindId: kind === 'prompts' && outcome.decision === 'restored',
  }))),
} as const

type Copy = readonly [title: string, body: string]
const translations: Record<TrashLocale, readonly [Copy, Copy]> = {
  ar: [['رُفض طلب الحذف الخاص بك', 'تمت استعادة «{name}» من سلة المهملات وأصبح متاحًا كما كان.'], ['تم حذف المحتوى الخاص بك', 'تمت الموافقة على طلب حذف «{name}» وحُذف نهائيًا.']],
  tr: [['Silme isteğiniz reddedildi', '“{name}” çöp kutusundan geri yüklendi ve eskisi gibi erişilebilir.'], ['İçeriğiniz silindi', '“{name}” için silme isteği onaylandı ve içerik kalıcı olarak silindi.']],
  de: [['Dein Löschantrag wurde abgelehnt', '„{name}“ wurde aus dem Papierkorb wiederhergestellt und ist wieder wie zuvor verfügbar.'], ['Dein Inhalt wurde gelöscht', 'Der Löschantrag für „{name}“ wurde genehmigt und der Inhalt dauerhaft gelöscht.']],
  fr: [['Votre demande de suppression a été refusée', '« {name} » a été restauré depuis la corbeille et est de nouveau disponible comme auparavant.'], ['Votre contenu a été supprimé', 'La demande de suppression de « {name} » a été acceptée et le contenu a été définitivement supprimé.']],
  es: [['Se rechazó tu solicitud de eliminación', '«{name}» se restauró de la papelera y vuelve a estar disponible como antes.'], ['Se eliminó tu contenido', 'Se aprobó la solicitud de eliminación de «{name}» y se eliminó de forma permanente.']],
  it: [['La tua richiesta di eliminazione è stata rifiutata', '«{name}» è stato ripristinato dal cestino ed è di nuovo disponibile come prima.'], ['Il tuo contenuto è stato eliminato', 'La richiesta di eliminazione di «{name}» è stata approvata e il contenuto è stato eliminato definitivamente.']],
  pt: [['O seu pedido de eliminação foi recusado', '«{name}» foi restaurado da lixeira e está novamente disponível como antes.'], ['O seu conteúdo foi eliminado', 'O pedido de eliminação de «{name}» foi aprovado e o conteúdo foi eliminado definitivamente.']],
  ru: [['Ваш запрос на удаление отклонён', '«{name}» восстановлено из корзины и снова доступно, как прежде.'], ['Ваш материал удалён', 'Запрос на удаление «{name}» одобрен, материал удалён навсегда.']],
  uk: [['Ваш запит на видалення відхилено', '«{name}» відновлено з кошика й знову доступно, як раніше.'], ['Ваш матеріал видалено', 'Запит на видалення «{name}» схвалено, матеріал видалено назавжди.']],
  nl: [['Je verwijderverzoek is afgewezen', '‘{name}’ is hersteld uit de prullenbak en is weer beschikbaar zoals voorheen.'], ['Je inhoud is verwijderd', 'Het verzoek om ‘{name}’ te verwijderen is goedgekeurd en de inhoud is definitief verwijderd.']],
  sv: [['Din begäran om borttagning avslogs', '”{name}” återställdes från papperskorgen och är tillgängligt som tidigare.'], ['Ditt innehåll har tagits bort', 'Begäran att ta bort ”{name}” godkändes och innehållet togs bort permanent.']],
  pl: [['Odrzucono Twoją prośbę o usunięcie', '„{name}” przywrócono z kosza i jest ponownie dostępne jak wcześniej.'], ['Twoja treść została usunięta', 'Zatwierdzono prośbę o usunięcie „{name}” i treść została trwale usunięta.']],
  hi: [['आपका हटाने का अनुरोध अस्वीकार हुआ', '“{name}” को ट्रैश से बहाल किया गया है और यह पहले की तरह उपलब्ध है।'], ['आपकी सामग्री हटा दी गई है', '“{name}” को हटाने का अनुरोध स्वीकृत हुआ और सामग्री स्थायी रूप से हटा दी गई।']],
  ur: [['آپ کی حذف کرنے کی درخواست مسترد ہو گئی', '«{name}» کو ردی کی ٹوکری سے بحال کر دیا گیا ہے اور یہ پہلے کی طرح دستیاب ہے۔'], ['آپ کا مواد حذف کر دیا گیا ہے', '«{name}» کو حذف کرنے کی درخواست منظور ہوئی اور مواد مستقل طور پر حذف کر دیا گیا۔']],
  bn: [['আপনার মুছে ফেলার অনুরোধ প্রত্যাখ্যাত হয়েছে', '“{name}” ট্র্যাশ থেকে পুনরুদ্ধার করা হয়েছে এবং আগের মতো আবার উপলব্ধ।'], ['আপনার কনটেন্ট মুছে ফেলা হয়েছে', '“{name}” মুছে ফেলার অনুরোধ অনুমোদিত হয়েছে এবং কনটেন্ট স্থায়ীভাবে মুছে ফেলা হয়েছে।']],
  ja: [['削除リクエストは却下されました', '「{name}」はゴミ箱から復元され、以前と同じように利用できます。'], ['コンテンツが削除されました', '「{name}」の削除リクエストが承認され、完全に削除されました。']],
  ko: [['삭제 요청이 거부되었습니다', '‘{name}’이(가) 휴지통에서 복원되어 이전처럼 이용할 수 있습니다.'], ['콘텐츠가 삭제되었습니다', '‘{name}’의 삭제 요청이 승인되어 영구적으로 삭제되었습니다.']],
  'zh-cn': [['您的删除请求未获批准', '“{name}”已从回收站恢复，可像以前一样访问。'], ['您的内容已删除', '“{name}”的删除请求已获批准，内容已永久删除。']],
  'zh-tw': [['您的刪除請求未獲核准', '「{name}」已從資源回收筒還原，可像之前一樣存取。'], ['您的內容已刪除', '「{name}」的刪除請求已獲核准，內容已永久刪除。']],
  az: [['Silmə sorğunuz rədd edildi', '“{name}” zibil qutusundan bərpa edildi və əvvəlki kimi əlçatandır.'], ['Məzmununuz silindi', '“{name}” üçün silmə sorğusu təsdiqləndi və məzmun həmişəlik silindi.']],
  id: [['Permintaan penghapusan Anda ditolak', '“{name}” dipulihkan dari tempat sampah dan kembali tersedia seperti sebelumnya.'], ['Konten Anda telah dihapus', 'Permintaan penghapusan “{name}” disetujui dan konten dihapus secara permanen.']],
  he: [['בקשת המחיקה שלך נדחתה', '״{name}״ שוחזר מסל המיחזור וזמין שוב כפי שהיה קודם.'], ['התוכן שלך נמחק', 'בקשת המחיקה של ״{name}״ אושרה והתוכן נמחק לצמיתות.']],
  ckb: [['داواکاری سڕینەوەکەت ڕەت کرایەوە', '«{name}» لە سەبەتەی خاشاک گەڕێنرایەوە و وەک پێشوو بەردەستە.'], ['ناوەڕۆکەکەت سڕایەوە', 'داواکاری سڕینەوەی «{name}» پەسەند کرا و بۆ هەمیشە سڕایەوە.']],
  ps: [['ستاسو د ړنګولو غوښتنه رد شوه', '«{name}» له کثافاتو بېرته راګرځول شوی او د پخوا په څېر د لاسرسي وړ دی.'], ['ستاسو منځپانګه ړنګه شوه', 'د «{name}» د ړنګولو غوښتنه ومنل شوه او منځپانګه د تل لپاره ړنګه شوه.']],
}
const patterns = trashDecisionNotice.templates.map(template => ({
  ...template, keyPattern: new RegExp(template.key), pathPattern: new RegExp(template.path),
  bodyPattern: new RegExp(template.body, 's'),
}))

export function trashDecisionNoticeCopy(
  notice: { kind: string; dedupeKey?: string; href: string; titleFa: string; bodyFa: string },
  locale: TrashLocale,
) {
  if (notice.kind !== trashDecisionNotice.kind || !notice.dedupeKey) return undefined
  for (const template of patterns) {
    if (template.title !== notice.titleFa || template.keyPattern.exec(notice.dedupeKey)?.[0] !== notice.dedupeKey
      || template.pathPattern.exec(notice.href)?.[0] !== notice.href) continue
    if (template.bindId && notice.href !== '/admin/prompts?edit=' + notice.dedupeKey.split(':')[2]) continue
    const bodyMatch = template.bodyPattern.exec(notice.bodyFa)
    if (!bodyMatch || bodyMatch[0] !== notice.bodyFa) continue
    const [title, body] = translations[locale][template.index]
    const lang = languageTag(locale)
    return { title, body: body.replace('{name}', () => bodyMatch[1]), lang, bodyLang: lang }
  }
}
