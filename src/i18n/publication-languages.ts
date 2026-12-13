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

/** Import the old list only until an editor saves an independent selection. */
export function editionLanguages(value: unknown, previous?: unknown): TranslationLocale[] {
  const input = value === 'inherit' || value == null ? previous : value
  const codes = typeof input === 'string' ? input.split(/[,،]/).map(code => code.trim().toLowerCase()) : []
  const allowed = [...new Set(codes.filter(isTranslationLocale))]
  return allowed.length ? allowed : ['en']
}

export function editionPaths(codes: readonly TranslationLocale[], journal = false) {
  return Object.fromEntries(codes.map(code => [code, '/' + code + (journal ? '/blog' : '')]))
}
