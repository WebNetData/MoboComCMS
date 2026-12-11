// Explicit path prefixes keep languages out of application and API namespaces.
export const translatedLocales = [
  'en', 'ar', 'tr', 'de', 'fr', 'es', 'it', 'pt', 'ru', 'uk',
  'nl', 'sv', 'pl', 'hi', 'ur', 'bn', 'ja', 'ko', 'zh-cn', 'zh-tw',
  'az', 'id', 'he', 'ckb', 'ps',
] as const
export type TranslationLocale = typeof translatedLocales[number]

export function isTranslationLocale(input: unknown): input is TranslationLocale {
  return translatedLocales.some(locale => locale === input)
}
