import { readJsonSetting } from '@/modules/settings/server'
import type { TranslationLocale } from '../../domain/publication-locales'

export const glossaryKey = (locale: TranslationLocale) => 'content.translation.terms.v1.' + locale
export async function glossary(locale: TranslationLocale) {
  const value = (await readJsonSetting(glossaryKey(locale)))?.terms
  return typeof value === 'string' ? value.slice(0, 4000) : ''
}
