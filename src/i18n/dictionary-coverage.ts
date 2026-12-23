import { dictionaries } from './dictionaries'
import type { TranslationLocale } from './publication-languages'

/** Counts explicit dictionary entries against the Persian interface, before any runtime fallback. */
export function dictionaryCoverage(codes: readonly TranslationLocale[]) {
  const keys = Object.keys(dictionaries.fa) as (keyof typeof dictionaries.fa)[]
  const catalogs: Partial<Record<TranslationLocale, Partial<Record<(typeof keys)[number], string>>>> = dictionaries
  const live: Partial<Record<TranslationLocale, number>> = {}
  for (const code of codes) {
    const catalog = catalogs[code]
    live[code] = catalog ? keys.filter(key => catalog[key]?.trim()).length : 0
  }
  return { total: keys.length, live }
}
