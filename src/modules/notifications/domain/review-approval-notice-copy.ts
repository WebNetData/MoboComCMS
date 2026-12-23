import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'

type ReviewLocale = Exclude<TranslationLocale, 'en'>
const segment = "(?:[A-Za-z0-9._~!'()*-]|%[0-9A-Fa-f]{2})+"

export const reviewApprovalNotice = {
  kind: 'REVIEW_APPROVED',
  title: 'نظر شما منتشر شد',
  key: '^review:[1-9][0-9]{0,9}:approved$',
  path: `^/${segment}(?:/${segment})*$`,
  body: '^نظر شما دربارهٔ «(.+)» تأیید و منتشر شد\\.$',
} as const

const templates: Record<ReviewLocale, readonly [title: string, body: string]> = {
  ar: ['تم نشر مراجعتك', 'تمت الموافقة على مراجعتك لـ«{name}» ونشرها.'],
  tr: ['Değerlendirmeniz yayımlandı', '“{name}” hakkındaki değerlendirmeniz onaylandı ve yayımlandı.'],
  de: ['Ihre Bewertung wurde veröffentlicht', 'Ihre Bewertung zu „{name}“ wurde genehmigt und veröffentlicht.'],
  fr: ['Votre avis est publié', 'Votre avis sur « {name} » a été approuvé et publié.'],
  es: ['Tu reseña se ha publicado', 'Tu reseña sobre «{name}» se ha aprobado y publicado.'],
  it: ['La tua recensione è stata pubblicata', 'La tua recensione di «{name}» è stata approvata e pubblicata.'],
  pt: ['A sua avaliação foi publicada', 'A sua avaliação de «{name}» foi aprovada e publicada.'],
  ru: ['Ваш отзыв опубликован', 'Ваш отзыв о «{name}» одобрен и опубликован.'],
  uk: ['Ваш відгук опубліковано', 'Ваш відгук про «{name}» схвалено й опубліковано.'],
  nl: ['Je beoordeling is gepubliceerd', 'Je beoordeling van ‘{name}’ is goedgekeurd en gepubliceerd.'],
  sv: ['Din recension har publicerats', 'Din recension av ”{name}” har godkänts och publicerats.'],
  pl: ['Twoja recenzja została opublikowana', 'Twoja recenzja „{name}” została zatwierdzona i opublikowana.'],
  hi: ['आपकी समीक्षा प्रकाशित हो गई है', '“{name}” के बारे में आपकी समीक्षा स्वीकृत और प्रकाशित हो गई है।'],
  ur: ['آپ کا جائزہ شائع ہو گیا ہے', '«{name}» کے بارے میں آپ کا جائزہ منظور کر کے شائع کر دیا گیا ہے۔'],
  bn: ['আপনার পর্যালোচনা প্রকাশিত হয়েছে', '“{name}” সম্পর্কে আপনার পর্যালোচনা অনুমোদন করে প্রকাশ করা হয়েছে।'],
  ja: ['レビューが公開されました', '「{name}」のレビューが承認され、公開されました。'],
  ko: ['리뷰가 게시되었습니다', '‘{name}’에 대한 리뷰가 승인되어 게시되었습니다.'],
  'zh-cn': ['您的评论已发布', '您对“{name}”的评论已获批准并发布。'],
  'zh-tw': ['您的評論已發布', '您對「{name}」的評論已獲核准並發布。'],
  az: ['Rəyiniz dərc olundu', '“{name}” haqqında rəyiniz təsdiqləndi və dərc olundu.'],
  id: ['Ulasan Anda telah diterbitkan', 'Ulasan Anda tentang “{name}” telah disetujui dan diterbitkan.'],
  he: ['הביקורת שלך פורסמה', 'הביקורת שלך על ״{name}״ אושרה ופורסמה.'],
  ckb: ['هەڵسەنگاندنەکەت بڵاو کرایەوە', 'هەڵسەنگاندنەکەت دەربارەی «{name}» پەسەند کرا و بڵاو کرایەوە.'],
  ps: ['ستاسو بیاکتنه خپره شوه', 'د «{name}» په اړه ستاسو بیاکتنه ومنل شوه او خپره شوه.'],
}

const key = new RegExp(reviewApprovalNotice.key)
const path = new RegExp(reviewApprovalNotice.path)
const bodyPattern = new RegExp(reviewApprovalNotice.body, 's')

export function reviewApprovalNoticeCopy(
  notice: { kind: string; dedupeKey?: string; href: string; titleFa: string; bodyFa: string },
  locale: ReviewLocale,
) {
  if (notice.kind !== reviewApprovalNotice.kind || notice.titleFa !== reviewApprovalNotice.title || !notice.dedupeKey
    || key.exec(notice.dedupeKey)?.[0] !== notice.dedupeKey || path.exec(notice.href)?.[0] !== notice.href) return undefined
  const match = bodyPattern.exec(notice.bodyFa)
  if (!match || match[0] !== notice.bodyFa) return undefined
  const [title, body] = templates[locale]
  const lang = languageTag(locale)
  return { title, body: body.replace('{name}', () => match[1]), lang, bodyLang: lang }
}
