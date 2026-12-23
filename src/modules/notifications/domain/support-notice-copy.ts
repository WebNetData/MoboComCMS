import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'

export const supportReply = {
  kind: 'TICKET_REPLY',
  title: 'پشتیبانی به تیکت شما پاسخ داد',
  pathPattern: '^/dashboard/tickets/([1-9][0-9]{0,9})$',
  bodyPrefix: 'تیکت شمارهٔ ',
  bodySuffix: ' پاسخ جدید دارد.',
}

export const supportAttention = {
  kind: 'SUPPORT_RESPONSE_ATTENTION',
  due: 'مهلت پاسخ نخست تیکت نزدیک است',
  overdue: 'مهلت پاسخ نخست تیکت گذشته است',
}

type AdditionalLanguage = Exclude<TranslationLocale, 'en'>
type SupportCopy = readonly [reply: string, replyBody: string, due: string, overdue: string]

const copies: Record<AdditionalLanguage, SupportCopy> = {
  ar: ['ردّ فريق الدعم على تذكرتك', 'هناك ردّ جديد على التذكرة رقم {id}.', 'يقترب موعد الردّ الأول على التذكرة', 'انقضى موعد الردّ الأول على التذكرة'],
  tr: ['Destek ekibi talebinizi yanıtladı', '{id} numaralı talebe yeni bir yanıt var.', 'Talebe ilk yanıt verme süresi yaklaşıyor', 'Talebe ilk yanıt verme süresi doldu'],
  de: ['Der Support hat auf Ihr Ticket geantwortet', 'Für Ticket Nr. {id} liegt eine neue Antwort vor.', 'Die Frist für die erste Antwort auf das Ticket läuft bald ab', 'Die Frist für die erste Antwort auf das Ticket ist abgelaufen'],
  fr: ['Le service d’assistance a répondu à votre ticket', 'Le ticket nº {id} a reçu une nouvelle réponse.', 'L’échéance de première réponse au ticket approche', 'L’échéance de première réponse au ticket est dépassée'],
  es: ['El equipo de asistencia respondió a tu solicitud', 'La solicitud n.º {id} tiene una nueva respuesta.', 'Se acerca el plazo para la primera respuesta a la solicitud', 'Venció el plazo para la primera respuesta a la solicitud'],
  it: ['L’assistenza ha risposto al tuo ticket', 'Il ticket n. {id} ha ricevuto una nuova risposta.', 'Si avvicina la scadenza per la prima risposta al ticket', 'La scadenza per la prima risposta al ticket è trascorsa'],
  pt: ['A equipe de suporte respondeu ao seu chamado', 'O chamado nº {id} tem uma nova resposta.', 'O prazo para a primeira resposta ao chamado está próximo', 'O prazo para a primeira resposta ao chamado expirou'],
  ru: ['Служба поддержки ответила на ваше обращение', 'На обращение № {id} поступил новый ответ.', 'Срок первого ответа на обращение скоро истечёт', 'Срок первого ответа на обращение истёк'],
  uk: ['Служба підтримки відповіла на ваше звернення', 'На звернення № {id} надійшла нова відповідь.', 'Наближається термін першої відповіді на звернення', 'Термін першої відповіді на звернення минув'],
  nl: ['De klantenservice heeft op je ticket gereageerd', 'Er is een nieuw antwoord op ticket nr. {id}.', 'De termijn voor het eerste antwoord op het ticket verloopt binnenkort', 'De termijn voor het eerste antwoord op het ticket is verstreken'],
  sv: ['Supporten har svarat på ditt ärende', 'Det finns ett nytt svar i ärende nr {id}.', 'Tidsfristen för det första svaret på ärendet närmar sig', 'Tidsfristen för det första svaret på ärendet har löpt ut'],
  pl: ['Zespół pomocy odpowiedział na Twoje zgłoszenie', 'Zgłoszenie nr {id} ma nową odpowiedź.', 'Zbliża się termin pierwszej odpowiedzi na zgłoszenie', 'Minął termin pierwszej odpowiedzi na zgłoszenie'],
  hi: ['सहायता टीम ने आपके टिकट का जवाब दिया', 'टिकट संख्या {id} पर नया जवाब आया है।', 'टिकट के पहले जवाब की समय-सीमा नज़दीक है', 'टिकट के पहले जवाब की समय-सीमा बीत गई है'],
  ur: ['معاونت کی ٹیم نے آپ کے ٹکٹ کا جواب دیا', 'ٹکٹ نمبر {id} پر نیا جواب آیا ہے۔', 'ٹکٹ کے پہلے جواب کی آخری مہلت قریب ہے', 'ٹکٹ کے پہلے جواب کی مہلت گزر گئی ہے'],
  bn: ['সহায়তা দল আপনার টিকিটের উত্তর দিয়েছে', '{id} নম্বর টিকিটে একটি নতুন উত্তর এসেছে।', 'টিকিটের প্রথম উত্তরের সময়সীমা ঘনিয়ে আসছে', 'টিকিটের প্রথম উত্তরের সময়সীমা পেরিয়ে গেছে'],
  ja: ['サポートがお問い合わせに返信しました', 'お問い合わせ番号 {id} に新しい返信があります。', 'お問い合わせへの初回返信の期限が近づいています', 'お問い合わせへの初回返信の期限が過ぎました'],
  ko: ['지원팀이 문의에 답변했습니다', '{id}번 문의에 새 답변이 있습니다.', '문의에 대한 첫 답변 기한이 다가오고 있습니다', '문의에 대한 첫 답변 기한이 지났습니다'],
  'zh-cn': ['客服已回复您的工单', '工单 #{id} 有新回复。', '工单的首次回复期限即将到期', '工单的首次回复期限已过'],
  'zh-tw': ['客服已回覆您的工單', '工單 #{id} 有新回覆。', '工單的首次回覆期限即將到期', '工單的首次回覆期限已過'],
  az: ['Dəstək komandası sorğunuza cavab verdi', '{id} nömrəli sorğuya yeni cavab var.', 'Sorğuya ilk cavab vermək üçün son tarix yaxınlaşır', 'Sorğuya ilk cavab vermək üçün ayrılan vaxt bitib'],
  id: ['Tim bantuan telah membalas tiket Anda', 'Tiket nomor {id} mendapat balasan baru.', 'Batas waktu tanggapan pertama untuk tiket ini sudah dekat', 'Batas waktu tanggapan pertama untuk tiket ini telah lewat'],
  he: ['צוות התמיכה השיב לפנייה שלך', 'יש תשובה חדשה לפנייה מספר {id}.', 'המועד האחרון לתשובה ראשונה לפנייה מתקרב', 'המועד האחרון לתשובה ראשונה לפנייה חלף'],
  ckb: ['تیمی پشتیوانی وەڵامی تیکەتەکەت دا', 'تیکەتی ژمارە {id} وەڵامێکی نوێی هەیە.', 'کاتی دیاریکراوی یەکەم وەڵامی تیکەت نزیکە', 'کاتی دیاریکراوی یەکەم وەڵامی تیکەت تێپەڕیوە'],
  ps: ['د ملاتړ ډلې ستاسو ټکټ ته ځواب درکړ', 'د {id} شمېرې ټکټ ته نوی ځواب راغلی دی.', 'ټکټ ته د لومړي ځواب وخت نږدې دی', 'ټکټ ته د لومړي ځواب ټاکلی وخت تېر شوی دی'],
}

const replyPath = new RegExp(supportReply.pathPattern)

/** Match only text generated by support. Ticket subjects and other custom text stay in their original language. */
export function supportNoticeCopy(notice: { kind: string; href: string; titleFa: string; bodyFa: string; bodyEn: string }, locale: AdditionalLanguage) {
  const [reply, replyBody, due, overdue] = copies[locale]
  if (notice.kind === supportReply.kind && notice.titleFa === supportReply.title) {
    const ticketId = replyPath.exec(notice.href)?.[1]
    if (ticketId && notice.bodyFa === supportReply.bodyPrefix + ticketId + supportReply.bodySuffix) {
      return { title: reply, body: replyBody.replace('{id}', ticketId), lang: languageTag(locale) }
    }
  }
  if (notice.kind !== supportAttention.kind || notice.bodyFa || notice.bodyEn) return undefined
  const title = notice.titleFa === supportAttention.due ? due : notice.titleFa === supportAttention.overdue ? overdue : undefined
  return title ? { title, body: '', lang: languageTag(locale) } : undefined
}
