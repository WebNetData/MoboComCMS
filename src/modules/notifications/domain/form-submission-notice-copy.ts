import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'

const id = '[1-9][0-9]{0,9}'
export const formSubmissionNotice = {
  kind: 'FORM',
  key: `^form:${id}:${id}$`,
  path: `^/admin/forms\\?form=${id}&tab=inbox$`,
  title: '^پاسخ تازه در «(.+)»$',
} as const

type FormNoticeLocale = Exclude<TranslationLocale, 'en'>
const titles: Record<FormNoticeLocale, string> = {
  ar: 'رد جديد على نموذج «{name}»',
  tr: '“{name}” formuna yeni yanıt',
  de: 'Neue Antwort zum Formular „{name}“',
  fr: 'Nouvelle réponse au formulaire « {name} »',
  es: 'Nueva respuesta al formulario «{name}»',
  it: 'Nuova risposta al modulo «{name}»',
  pt: 'Nova resposta ao formulário «{name}»',
  ru: 'Новый ответ на форму «{name}»',
  uk: 'Нова відповідь на форму «{name}»',
  nl: 'Nieuw antwoord op het formulier ‘{name}’',
  sv: 'Nytt svar på formuläret ”{name}”',
  pl: 'Nowa odpowiedź w formularzu „{name}”',
  hi: '“{name}” फ़ॉर्म पर नया जवाब',
  ur: 'فارم ”{name}“ پر نیا جواب',
  bn: '“{name}” ফর্মে নতুন উত্তর',
  ja: 'フォーム「{name}」に新しい回答',
  ko: '‘{name}’ 양식에 새 응답이 있습니다',
  'zh-cn': '表单“{name}”收到新回复',
  'zh-tw': '表單「{name}」收到新回覆',
  az: '“{name}” formasına yeni cavab',
  id: 'Tanggapan baru untuk formulir “{name}”',
  he: 'תשובה חדשה לטופס ״{name}״',
  ckb: 'وەڵامێکی نوێ بۆ فۆڕمی «{name}»',
  ps: 'د «{name}» فورمې ته نوی ځواب',
}

const key = new RegExp(formSubmissionNotice.key)
const path = new RegExp(formSubmissionNotice.path)
const title = new RegExp(formSubmissionNotice.title, 's')

export function formSubmissionNoticeCopy(
  notice: { kind: string; dedupeKey?: string; href: string; titleFa: string; bodyFa: string },
  locale: FormNoticeLocale,
) {
  if (notice.kind !== formSubmissionNotice.kind || !notice.dedupeKey) return undefined
  if (key.exec(notice.dedupeKey)?.[0] !== notice.dedupeKey || path.exec(notice.href)?.[0] !== notice.href) return undefined
  const match = title.exec(notice.titleFa)
  const name = match?.[1]
  if (!name || match?.[0] !== notice.titleFa) return undefined
  return {
    title: titles[locale].replace('{name}', () => name),
    body: notice.bodyFa, lang: languageTag(locale), bodyLang: 'fa',
  }
}
