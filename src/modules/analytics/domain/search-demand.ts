import { isTranslationLocale, type TranslationLocale } from '@/i18n/publication-languages'
import { normalizePersian } from '@/shared/text/persian'

/** The section comes from the selected search scope, not from keywords in the query. */
export const SEARCH_DEMAND_SECTIONS = {
  product: 'store', title: 'cinema', person: 'cinema', game: 'games', software: 'software',
  track: 'music', album: 'music', artist: 'music', post: 'magazine', thread: 'forum',
} as const

export type SearchDemandType = keyof typeof SEARCH_DEMAND_SECTIONS | 'page' | 'all'
export type SearchDemandLocale = 'fa' | TranslationLocale
export type SearchDemandContext = { query: string; type: string; locale: SearchDemandLocale }
export type SearchDemandSignal = {
  value: string
  type: SearchDemandType
  locale: SearchDemandLocale
  empty: number
  few: number
  total: number
}

export const SEARCH_DEMAND_PREFIX = 'search-demand:'

export function isSearchDemandType(type: string): type is SearchDemandType {
  return type === 'all' || type === 'page' || Object.hasOwn(SEARCH_DEMAND_SECTIONS, type)
}

export function isSearchDemandLocale(locale: string): locale is SearchDemandLocale {
  return locale === 'fa' || isTranslationLocale(locale)
}

export function safeSearchDemandQuery(raw: string) {
  const value = raw.normalize('NFKC').trim()
  // Check the raw spelling before normalization drops the punctuation in addresses and phone numbers.
  if (!value || /[@\u0000-\u001f]|:\/\/|\bwww\.|(?:[0-9۰-۹٠-٩][\s.()+-]*){6}/iu.test(value)) return ''
  return normalizePersian(value).slice(0, 100).trim()
}

export function searchDemandDimension(context: SearchDemandContext, results: number) {
  if (!isSearchDemandType(context.type) || !isSearchDemandLocale(context.locale)
    || !Number.isSafeInteger(results) || results < 0) return null
  const bucket = results === 0 ? 'empty' : results <= 2 ? 'few' : 'enough'
  return `${SEARCH_DEMAND_PREFIX}${context.locale}:${context.type}:${bucket}`
}
