export type LanguageDirection = 'ltr' | 'rtl'

// Script fallback for engines that lack Intl.Locale.getTextInfo().
const rightToLeftScripts = new Set([
  'Adlm', 'Arab', 'Armi', 'Avst', 'Chrs', 'Elym', 'Hatr', 'Hebr', 'Hung', 'Khar', 'Lydi', 'Mand',
  'Mani', 'Mend', 'Merc', 'Mero', 'Narb', 'Nbat', 'Nkoo', 'Ougr', 'Palm', 'Phli', 'Phlp', 'Phnx',
  'Prti', 'Rohg', 'Samr', 'Sarb', 'Sogd', 'Sogo', 'Syrc', 'Thaa', 'Yezi',
])

export function directionOfLanguage(language: string): LanguageDirection {
  try {
    const locale = new Intl.Locale(language) as Intl.Locale & {
      getTextInfo?: () => { direction?: LanguageDirection }
    }
    const direction = locale.getTextInfo?.().direction
    if (direction === 'rtl' || direction === 'ltr') return direction
    return rightToLeftScripts.has(locale.maximize().script || '') ? 'rtl' : 'ltr'
  } catch { return 'ltr' }
}

export function languageTag(language: string) {
  return Intl.getCanonicalLocales(language)[0]
}

export function languageName(language: string, displayLanguage = language) {
  const tag = languageTag(language)
  try { return new Intl.DisplayNames(displayLanguage, { type: 'language' }).of(tag) || tag }
  catch { return tag }
}
