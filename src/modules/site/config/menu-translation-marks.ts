import { isTranslationLocale } from '@/i18n/publication-languages'
import type { MenuTextField, SiteLink } from './types'

export const MENU_TEXT_FINGERPRINT_LENGTH = 24
export const isMenuTranslationMark = (value: unknown): value is string =>
  typeof value === 'string' && value.length === MENU_TEXT_FINGERPRINT_LENGTH * 2 && /^[a-f0-9]+$/.test(value)

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

export function validMenuTranslationMarks(value: unknown) {
  return value === undefined || (record(value) && Object.entries(value).every(([field, marks]) =>
    (field === 'label' || field === 'description') && record(marks) &&
    Object.entries(marks).every(([locale, mark]) => isTranslationLocale(locale) && isMenuTranslationMark(mark))))
}

/** Editing a target language takes that field out of the generated workflow. */
export function editMenuText(link: SiteLink, field: MenuTextField, locale: string, text: string): Partial<SiteLink> {
  const edit = { [field]: { fa: '', en: '', ...link[field], [locale]: text } }
  const marks = link.translationMarks
  if (!marks || !isTranslationLocale(locale) || !marks[field]?.[locale]) return edit
  const byLanguage = { ...marks[field] }
  delete byLanguage[locale]
  const remaining = { ...marks }
  if (Object.keys(byLanguage).length) remaining[field] = byLanguage
  else delete remaining[field]
  return { ...edit, translationMarks: Object.keys(remaining).length ? remaining : undefined }
}
