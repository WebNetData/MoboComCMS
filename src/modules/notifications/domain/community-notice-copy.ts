import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'

const username = '@([a-z0-9_]{3,20})'
export const communityNotice = {
  pathPattern: '^/feed/p/[1-9][0-9]{0,9}$',
  templates: [
    { kind: 'COMMUNITY_LIKE', titlePattern: `^${username} پست شما را پسندید$` },
    { kind: 'COMMUNITY_COMMENT', titlePattern: `^${username} برای پست شما دیدگاه گذاشت$` },
    { kind: 'COMMUNITY_MENTION', titlePattern: `^${username} در یک پست از شما نام برد$` },
    { kind: 'COMMUNITY_MENTION', titlePattern: `^${username} در یک دیدگاه از شما نام برد$` },
  ],
} as const

type CommunityCopy = readonly [string, string, string, string]
const copies: Record<TranslationLocale, CommunityCopy> = {
  en: ['{user} liked your post', '{user} commented on your post', '{user} mentioned you in a post', '{user} mentioned you in a comment'],
  ar: ['أعجب {user} بمنشورك', 'علّق {user} على منشورك', 'أشار إليك {user} في منشور', 'أشار إليك {user} في تعليق'],
  tr: ['{user} gönderinizi beğendi', '{user} gönderinize yorum yaptı', '{user} bir gönderide sizden bahsetti', '{user} bir yorumda sizden bahsetti'],
  de: ['{user} gefällt dein Beitrag', '{user} hat deinen Beitrag kommentiert', '{user} hat dich in einem Beitrag erwähnt', '{user} hat dich in einem Kommentar erwähnt'],
  fr: ['{user} a aimé votre publication', '{user} a commenté votre publication', '{user} vous a mentionné dans une publication', '{user} vous a mentionné dans un commentaire'],
  es: ['A {user} le gustó tu publicación', '{user} comentó tu publicación', '{user} te mencionó en una publicación', '{user} te mencionó en un comentario'],
  it: ['A {user} piace il tuo post', '{user} ha commentato il tuo post', '{user} ti ha menzionato in un post', '{user} ti ha menzionato in un commento'],
  pt: ['{user} curtiu sua publicação', '{user} comentou sua publicação', '{user} mencionou você em uma publicação', '{user} mencionou você em um comentário'],
  ru: ['{user} понравилась ваша публикация', '{user} оставил комментарий к вашей публикации', '{user} упомянул вас в публикации', '{user} упомянул вас в комментарии'],
  uk: ['{user} уподобав вашу публікацію', '{user} прокоментував вашу публікацію', '{user} згадав вас у публікації', '{user} згадав вас у коментарі'],
  nl: ['{user} vindt je bericht leuk', '{user} heeft op je bericht gereageerd', '{user} heeft je in een bericht genoemd', '{user} heeft je in een reactie genoemd'],
  sv: ['{user} gillade ditt inlägg', '{user} kommenterade ditt inlägg', '{user} nämnde dig i ett inlägg', '{user} nämnde dig i en kommentar'],
  pl: ['{user} polubił Twój post', '{user} skomentował Twój post', '{user} wspomniał o Tobie w poście', '{user} wspomniał o Tobie w komentarzu'],
  hi: ['{user} ने आपकी पोस्ट पसंद की', '{user} ने आपकी पोस्ट पर टिप्पणी की', '{user} ने एक पोस्ट में आपका उल्लेख किया', '{user} ने एक टिप्पणी में आपका उल्लेख किया'],
  ur: ['{user} نے آپ کی پوسٹ پسند کی', '{user} نے آپ کی پوسٹ پر تبصرہ کیا', '{user} نے ایک پوسٹ میں آپ کا ذکر کیا', '{user} نے ایک تبصرے میں آپ کا ذکر کیا'],
  bn: ['{user} আপনার পোস্ট পছন্দ করেছেন', '{user} আপনার পোস্টে মন্তব্য করেছেন', '{user} একটি পোস্টে আপনাকে উল্লেখ করেছেন', '{user} একটি মন্তব্যে আপনাকে উল্লেখ করেছেন'],
  ja: ['{user} があなたの投稿にいいねしました', '{user} があなたの投稿にコメントしました', '{user} が投稿であなたにメンションしました', '{user} がコメントであなたにメンションしました'],
  ko: ['{user} 님이 회원님의 게시물을 좋아합니다', '{user} 님이 회원님의 게시물에 댓글을 남겼습니다', '{user} 님이 게시물에서 회원님을 언급했습니다', '{user} 님이 댓글에서 회원님을 언급했습니다'],
  'zh-cn': ['{user} 赞了你的帖子', '{user} 评论了你的帖子', '{user} 在帖子中提到了你', '{user} 在评论中提到了你'],
  'zh-tw': ['{user} 對你的貼文按讚', '{user} 在你的貼文留言', '{user} 在貼文中提及你', '{user} 在留言中提及你'],
  az: ['{user} paylaşımınızı bəyəndi', '{user} paylaşımınıza şərh yazdı', '{user} paylaşımda sizi qeyd etdi', '{user} şərhdə sizi qeyd etdi'],
  id: ['{user} menyukai kiriman Anda', '{user} mengomentari kiriman Anda', '{user} menyebut Anda dalam kiriman', '{user} menyebut Anda dalam komentar'],
  he: ['{user} אהב את הפוסט שלך', '{user} הוסיף תגובה לפוסט שלך', '{user} הזכיר אותך בפוסט', '{user} הזכיר אותך בתגובה'],
  ckb: ['{user} حەزی لە پۆستەکەت کرد', '{user} لێدوانی لەسەر پۆستەکەت نووسی', '{user} لە پۆستێکدا ناوی تۆی هێنا', '{user} لە لێدوانێکدا ناوی تۆی هێنا'],
  ps: ['{user} ستاسو پوسټ خوښ کړ', '{user} ستاسو پر پوسټ تبصره وکړه', '{user} په یوه پوسټ کې ستاسو یادونه وکړه', '{user} په یوه تبصره کې ستاسو یادونه وکړه'],
}

const pathPattern = new RegExp(communityNotice.pathPattern)
const templates = communityNotice.templates.map(template => ({ ...template, pattern: new RegExp(template.titlePattern) }))

/** Localize the fixed event title; the member's original excerpt remains in its source language. */
export function communityNoticeCopy(notice: { kind: string; href: string; titleFa: string; bodyFa: string }, locale: TranslationLocale) {
  if (pathPattern.exec(notice.href)?.[0] !== notice.href) return undefined
  for (const [index, template] of templates.entries()) {
    if (notice.kind !== template.kind) continue
    const match = template.pattern.exec(notice.titleFa)
    if (!match || match[0] !== notice.titleFa) continue
    return { title: copies[locale][index].replace('{user}', '@' + match[1]), body: notice.bodyFa, lang: languageTag(locale), bodyLang: 'fa' }
  }
  return undefined
}
