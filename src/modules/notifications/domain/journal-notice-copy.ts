import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'

export const journalNotice = {
  reviewKind: 'POST_REVIEW',
  reviewPath: '^/admin/posts[?]edit=[1-9][0-9]{0,9}$',
  reviewTitles: ['نوشتهٔ شما تأیید شد', 'نوشتهٔ شما برای اصلاح برگشت', 'پیشنهاد ویرایش شما اعمال شد', 'پیشنهاد ویرایش شما پذیرفته نشد'],
  approvalKind: 'COMMENT_APPROVED',
  approvalTitle: 'دیدگاه شما منتشر شد',
  replyKind: 'COMMENT_REPLY',
  replyTitle: '^پاسخ تازه به دیدگاه شما زیر «([^\r\n]+)»$',
  commentPath: '^/blog/(?:[A-Za-z0-9_.-]|%[0-9A-Fa-f]{2})+$',
} as const

// Review approved, review returned, revision applied, revision declined, comment approved, comment reply.
type JournalTitles = readonly [string, string, string, string, string, string]
type JournalLocale = Exclude<TranslationLocale, 'en'>
const titles: Record<JournalLocale, JournalTitles> = {
  ar: ['تمت الموافقة على مقالك', 'أُعيد مقالك لإجراء تعديلات', 'تم تطبيق تعديلك المقترح', 'لم يُقبل تعديلك المقترح', 'تم نشر تعليقك', 'رد جديد على تعليقك على «{article}»'],
  tr: ['Yazınız onaylandı', 'Yazınız düzeltme için iade edildi', 'Önerdiğiniz düzenleme uygulandı', 'Önerdiğiniz düzenleme kabul edilmedi', 'Yorumunuz yayımlandı', '“{article}” yazısındaki yorumunuza yeni yanıt'],
  de: ['Dein Artikel wurde freigegeben', 'Dein Artikel wurde zur Überarbeitung zurückgegeben', 'Deine Änderung wurde übernommen', 'Deine Änderung wurde abgelehnt', 'Dein Kommentar wurde veröffentlicht', 'Neue Antwort auf deinen Kommentar zu „{article}“'],
  fr: ['Votre article a été approuvé', 'Votre article vous a été renvoyé pour révision', 'Votre modification a été appliquée', 'Votre modification a été refusée', 'Votre commentaire a été publié', 'Nouvelle réponse à votre commentaire sur « {article} »'],
  es: ['Se aprobó tu artículo', 'Se devolvió tu artículo para que lo revises', 'Se aplicó tu edición propuesta', 'No se aceptó tu edición propuesta', 'Se publicó tu comentario', 'Nueva respuesta a tu comentario en «{article}»'],
  it: ['Il tuo articolo è stato approvato', 'Il tuo articolo ti è stato restituito per una revisione', 'La modifica che hai proposto è stata applicata', 'La modifica che hai proposto non è stata accettata', 'Il tuo commento è stato pubblicato', 'Nuova risposta al tuo commento su «{article}»'],
  pt: ['Seu artigo foi aprovado', 'Seu artigo foi devolvido para revisão', 'Sua edição sugerida foi aplicada', 'Sua edição sugerida não foi aceita', 'Seu comentário foi publicado', 'Nova resposta ao seu comentário sobre “{article}”'],
  ru: ['Ваша статья одобрена', 'Ваша статья возвращена на доработку', 'Ваша правка внесена', 'Ваша правка отклонена', 'Ваш комментарий опубликован', 'Новый ответ на ваш комментарий к статье «{article}»'],
  uk: ['Вашу статтю схвалено', 'Вашу статтю повернуто на доопрацювання', 'Вашу правку внесено', 'Вашу правку відхилено', 'Ваш коментар опубліковано', 'Нова відповідь на ваш коментар до статті «{article}»'],
  nl: ['Je artikel is goedgekeurd', 'Je artikel is teruggestuurd voor aanpassingen', 'Je voorgestelde wijziging is toegepast', 'Je voorgestelde wijziging is afgewezen', 'Je reactie is gepubliceerd', 'Nieuw antwoord op je reactie bij ‘{article}’'],
  sv: ['Din artikel har godkänts', 'Din artikel har skickats tillbaka för ändringar', 'Din föreslagna ändring har införts', 'Din föreslagna ändring har avslagits', 'Din kommentar har publicerats', 'Nytt svar på din kommentar till ”{article}”'],
  pl: ['Twój artykuł został zatwierdzony', 'Twój artykuł został zwrócony do poprawy', 'Twoja propozycja zmiany została wdrożona', 'Twoja propozycja zmiany została odrzucona', 'Twój komentarz został opublikowany', 'Nowa odpowiedź na Twój komentarz do „{article}”'],
  hi: ['आपका लेख स्वीकृत हो गया है', 'आपका लेख संशोधन के लिए लौटा दिया गया है', 'आपका सुझाया गया संपादन लागू कर दिया गया है', 'आपका सुझाया गया संपादन स्वीकार नहीं किया गया', 'आपकी टिप्पणी प्रकाशित हो गई है', '“{article}” पर आपकी टिप्पणी का नया जवाब'],
  ur: ['آپ کا مضمون منظور ہو گیا ہے', 'آپ کا مضمون اصلاح کے لیے واپس بھیج دیا گیا ہے', 'آپ کی تجویز کردہ ترمیم لاگو کر دی گئی ہے', 'آپ کی تجویز کردہ ترمیم قبول نہیں کی گئی', 'آپ کا تبصرہ شائع ہو گیا ہے', '«{article}» پر آپ کے تبصرے کا نیا جواب'],
  bn: ['আপনার নিবন্ধ অনুমোদিত হয়েছে', 'আপনার নিবন্ধ সংশোধনের জন্য ফেরত পাঠানো হয়েছে', 'আপনার প্রস্তাবিত সম্পাদনা কার্যকর করা হয়েছে', 'আপনার প্রস্তাবিত সম্পাদনা গ্রহণ করা হয়নি', 'আপনার মন্তব্য প্রকাশিত হয়েছে', '“{article}”-এ আপনার মন্তব্যের নতুন উত্তর'],
  ja: ['記事が承認されました', '記事が修正のため差し戻されました', '提案した編集が反映されました', '提案した編集は採用されませんでした', 'コメントが公開されました', '「{article}」へのコメントに新しい返信があります'],
  ko: ['내 글이 승인되었습니다', '내 글이 수정을 위해 반려되었습니다', '제안한 수정이 반영되었습니다', '제안한 수정이 채택되지 않았습니다', '내 댓글이 게시되었습니다', '‘{article}’에 남긴 댓글에 새 답글이 있습니다'],
  'zh-cn': ['你的文章已获批准', '你的文章已退回修改', '你建议的修改已采纳', '你建议的修改未获采纳', '你的评论已发布', '你在《{article}》下的评论有了新回复'],
  'zh-tw': ['你的文章已獲核准', '你的文章已退回修改', '你建議的修改已採納', '你建議的修改未獲採納', '你的留言已發布', '你在《{article}》下的留言有了新回覆'],
  az: ['Məqaləniz təsdiqləndi', 'Məqaləniz düzəliş üçün geri qaytarıldı', 'Təklif etdiyiniz düzəliş tətbiq edildi', 'Təklif etdiyiniz düzəliş qəbul edilmədi', 'Şərhiniz yayımlandı', '“{article}” məqaləsindəki şərhinizə yeni cavab'],
  id: ['Artikel Anda disetujui', 'Artikel Anda dikembalikan untuk diperbaiki', 'Usulan suntingan Anda diterapkan', 'Usulan suntingan Anda tidak diterima', 'Komentar Anda telah diterbitkan', 'Balasan baru untuk komentar Anda pada “{article}”'],
  he: ['המאמר שלך אושר', 'המאמר שלך הוחזר לתיקונים', 'העריכה שהצעת יושמה', 'העריכה שהצעת לא התקבלה', 'התגובה שלך פורסמה', 'תשובה חדשה לתגובה שלך על ״{article}״'],
  ckb: ['وتارەکەت پەسەند کرا', 'وتارەکەت بۆ دەستکاری گەڕێندرایەوە', 'دەستکاریی پێشنیارکراوت جێبەجێ کرا', 'دەستکاریی پێشنیارکراوت قبوڵ نەکرا', 'لێدوانەکەت بڵاو کرایەوە', 'وەڵامێکی نوێ بۆ لێدوانەکەت لەسەر «{article}»'],
  ps: ['ستاسو مقاله ومنل شوه', 'ستاسو مقاله د سمون لپاره بېرته واستول شوه', 'ستاسو وړاندیز شوی سمون پلي شو', 'ستاسو وړاندیز شوی سمون ونه منل شو', 'ستاسو تبصره خپره شوه', 'پر «{article}» ستاسو تبصرې ته نوی ځواب'],
}

const reviewPath = new RegExp(journalNotice.reviewPath)
const commentPath = new RegExp(journalNotice.commentPath)
const replyTitle = new RegExp(journalNotice.replyTitle)
const exactMatch = (pattern: RegExp, value: string) => {
  const match = pattern.exec(value)
  return match?.[0] === value ? match : null
}

/** Localize the producer's title and keep the original editorial note or comment excerpt. */
export function journalNoticeCopy(notice: { kind: string; href: string; titleFa: string; bodyFa: string }, locale: JournalLocale) {
  const copy = titles[locale]
  const display = (title: string) => ({ title, body: notice.bodyFa, lang: languageTag(locale), bodyLang: 'fa' })
  if (notice.kind === journalNotice.reviewKind && exactMatch(reviewPath, notice.href)) {
    const index = journalNotice.reviewTitles.findIndex(title => notice.titleFa === title)
    return index >= 0 ? display(copy[index]) : undefined
  }
  if (!exactMatch(commentPath, notice.href)) return undefined
  if (notice.kind === journalNotice.approvalKind && notice.titleFa === journalNotice.approvalTitle) return display(copy[4])
  if (notice.kind === journalNotice.replyKind) {
    const match = exactMatch(replyTitle, notice.titleFa)
    if (match) return display(copy[5].replace('{article}', () => match[1]))
  }
  return undefined
}
