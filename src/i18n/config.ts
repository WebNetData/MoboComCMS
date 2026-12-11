import { dictionaries, LOCALES, type Locale } from './dictionaries'
import { directionOfLanguage } from './language-direction'

export function isLocale(x: string | undefined | null): x is Locale {
  return !!x && (LOCALES as readonly string[]).includes(x)
}

export const dirOf = directionOfLanguage

export function dict(locale: Locale) {
  return dictionaries[locale] ?? dictionaries.en
}

export function normalizeLocale(value: string | undefined | null, fallback: Locale = 'en'): Locale {
  return isLocale(value) ? value : fallback
}
