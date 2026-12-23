import { isModuleEnabled } from '@/extensions/server/modules'
import { isTranslationLocale, type TranslationLocale } from '@/i18n/publication-languages'
import { recordSearch } from '@/modules/analytics/server/collect'
import { isItemType, itemKey, ITEM_MODULE, type ItemType } from '@/modules/content/domain/items'
import { enabledItemTypes } from '@/modules/content/server/registry'
import { catalogSearchCards } from '@/modules/content/server/translations/catalog'
import { catalogBodyText } from '@/modules/content/server/translations/catalog-search-text'
import { siteEditions } from '@/modules/content/server/translations/editions'
import { publicationSearchCards } from '@/modules/content/server/translations/public'
import { formsAvailable } from '@/modules/forms/server/availability'
import { formEditionSearchCards } from '@/modules/forms/server/search-editions'
import { hasFacets, meetsRating, NO_FACETS, normalizeFacets, sinceDate, type SearchFacetInput } from '@/modules/search/domain/facets'
import { correctionFromTitle, typoCandidateTerms } from '@/modules/search/domain/typo-correction'
import { dimensionRatingsOfItems, ratingsOfItems } from '@/modules/reviews/server/ratings'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'
import { normalizePersian, relevance, searchableText, searchTokens } from '@/shared/text/persian'
import { editionCandidates, type EditionCandidate } from './edition-candidates'
import { PAGE_SIZE, type SearchHit, type SearchResult } from './search'

const RESULT_LIMIT = 1000
const SUGGEST_LIMIT = 80
const RESULT_LOOKAHEAD = 4000
const SUGGEST_LOOKAHEAD = 320
export const isSearchEditionType = (type: unknown): type is EditionType => type === 'page' || type === 'form' || isItemType(type)
type EditionType = ItemType | 'page' | 'form'
type RequestedEditionType = EditionType | 'hosting-plan'
type EditionHit = Omit<SearchHit, 'type'> & { type: EditionType }
export type EditionSearchResult = Omit<SearchResult, 'type' | 'hits' | 'counts'> & {
  type: EditionType | 'all'
  hits: EditionHit[]
  counts: Partial<Record<EditionType, number>>
  locale: TranslationLocale | null
}

export function wantsSearchEdition(locale: unknown) {
  return locale != null && locale !== '' && locale !== 'fa'
}

async function projectBatch(locale: TranslationLocale, batch: EditionCandidate[], tokens?: string[]) {
  const refs = batch.flatMap(row => row.source === 'catalog' && isItemType(row.type) ? [{ type: row.type, id: row.id }] : [])
  const [publications, catalog, forms] = await Promise.all([
    publicationSearchCards(locale, batch.filter(row => row.source === 'publication').map(row => row.id), 'metadata'),
    catalogSearchCards(locale, refs),
    formEditionSearchCards(locale, batch.filter(row => row.source === 'form').map(row => row.id)),
  ])
  const metadataHits: typeof publications = []
  const bodyIds: number[] = []
  for (const card of publications) {
    if (!tokens || relevance(tokens, card.title, searchableText(card.title, card.summary))) metadataHits.push(card)
    else bodyIds.push(card.editionId)
  }
  const bodyHits = await publicationSearchCards(locale, bodyIds, 'body')
  const articles = new Map([...metadataHits, ...bodyHits].map(row => [
    row.editionId, { ...row, type: (row.kind === 'pages' ? 'page' : 'post') as 'page' | 'post' },
  ]))
  const inventory = new Map(catalog.map(row => [
    row.type + ':' + row.sourceId, { ...row, body: tokens ? catalogBodyText(row.body) : '' },
  ]))
  const formCards = new Map(forms.map(card => [card.sourceId, card]))
  return batch.map(row => row.source === 'publication' ? articles.get(row.id)
    : row.source === 'form' ? formCards.get(row.id) : inventory.get(row.type + ':' + row.id))
    .filter(row => row !== undefined)
}

async function editionScope(type: EditionType | 'all', types?: readonly RequestedEditionType[]) {
  const [closed, enabled] = await Promise.all([closedSectionPlugins(), enabledItemTypes()])
  const allowed = (kind: EditionType) => (type === 'all' || type === kind) && (!types?.length || types.includes(kind))
  return {
    catalogTypes: enabled.filter(kind => kind !== 'post' && allowed(kind) &&
      (kind === 'studio' ? !(closed.has('games') && closed.has('software')) : !closed.has(ITEM_MODULE[kind]))),
    includePages: allowed('page'),
    includePosts: allowed('post') && enabled.includes('post') && !closed.has('journal'),
    includeForms: allowed('form') && !closed.has('forms') && await formsAvailable(),
  }
}

export async function suggestEditionCorrection(query: string, locale: TranslationLocale, type: EditionType | 'all') {
  const tokens = searchTokens(query)
  const terms = typoCandidateTerms(tokens)
  if (!terms.length || !await isModuleEnabled('search') || !(await siteEditions()).codes.includes(locale)) return null
  const scope = await editionScope(type)
  const candidates = await editionCandidates({
    ...scope, locale, tokens, now: new Date(), since: null, limit: SUGGEST_LIMIT, match: 'title-typo',
  })
  if (!candidates.length || candidates.length === SUGGEST_LIMIT) return null
  const corrections = new Set<string>()
  for (const card of await projectBatch(locale, candidates)) {
    const correction = correctionFromTitle(tokens, normalizePersian(card.title))
    if (correction) corrections.add(correction)
    if (corrections.size > 1) return null
  }
  const [correction] = corrections
  if (!correction) return null
  const verified = await searchEditions({ q: correction, locale, type, suggestion: true, log: false })
  return verified.hits.some(hit => correctionFromTitle(tokens, normalizePersian(hit.title)) === correction)
    ? correction : null
}

function bodySnippet(text: string, tokens: string[]) {
  const terms = tokens.map(token => ({ token, prefix: token.length < 3 && !/\d/.test(token) }))
  for (const word of text.matchAll(/\S+/g)) {
    const normalized = normalizePersian(word[0])
    if (!terms.some(({ token, prefix }) => prefix ? normalized.split(' ').some(part => part.startsWith(token)) : normalized.includes(token))) continue
    const start = Math.max(0, word.index - 35)
    return (start > 0 ? '…' : '') + text.slice(start, word.index + 105).replace(/\s+/g, ' ').trim()
      + (word.index + 105 < text.length ? '…' : '')
  }
  return ''
}

export async function searchEditions(input: {
  q: unknown
  locale: unknown
  type?: unknown
  types?: readonly RequestedEditionType[]
  page?: unknown
  suggestion?: boolean
  log?: boolean
  facets?: SearchFacetInput
}): Promise<EditionSearchResult> {
  const { q, locale, type: requestedType, types, suggestion } = input
  const type = isSearchEditionType(requestedType) ? requestedType : 'all'
  const query = typeof q === 'string' ? q.trim().slice(0, 100) : ''
  const tokens = searchTokens(query)
  const facets = suggestion ? NO_FACETS : normalizeFacets(input.facets)
  const empty: EditionSearchResult = {
    locale: null, type, query, tokens, facets, hits: [], counts: {}, total: 0, page: 1,
    pages: 0, totalPages: 0, capped: false, cursorReset: false, previousCursor: null, nextCursor: null,
  }
  if (!isTranslationLocale(locale) || !await isModuleEnabled('search') || !(await siteEditions()).codes.includes(locale)) return empty
  const result = { ...empty, locale }
  if (!tokens.length || facets.access === 'members') return result

  const scope = await editionScope(type, types)
  const now = new Date()
  const since = sinceDate(facets, now)
  const limit = suggestion ? SUGGEST_LIMIT : RESULT_LIMIT
  const candidates = await editionCandidates({
    ...scope, locale, tokens, now, since,
    limit: suggestion ? SUGGEST_LOOKAHEAD : RESULT_LOOKAHEAD,
  })
  const phrase = normalizePersian(query)
  const matches: { hit: EditionHit; published: number }[] = []
  let capped = false
  scan: for (let start = 0; start < candidates.length; start += 40) {
    const cards = await projectBatch(locale, candidates.slice(start, start + 40), tokens)
    const refs = cards.flatMap(card => isItemType(card.type) ? [{ type: card.type, id: card.sourceId }] : [])
    const [ratings, dimensions] = await Promise.all([
      refs.length && (facets.rated || facets.sort === 'rating') ? ratingsOfItems(refs) : null,
      refs.length && facets.dimension ? dimensionRatingsOfItems(refs, facets.dimension) : null,
    ])
    for (const card of cards) {
      if (card.publishedAt > now || (since && card.publishedAt < since)) continue
      const key = isItemType(card.type) ? itemKey({ type: card.type, id: card.sourceId }) : ''
      const rating = ratings?.get(key)
      if (!meetsRating(rating, facets.rated) || (facets.dimension && !meetsRating(dimensions?.get(key), facets.dimensionMin || 4))) continue
      const metadata = searchableText(card.title, card.summary)
      const metadataScore = relevance(tokens, card.title, metadata, phrase)
      const score = metadataScore || relevance(tokens, card.title, metadata + ' ' + normalizePersian(card.body), phrase)
      if (!score) continue
      const snippet = metadataScore ? card.summary
        : bodySnippet(card.body, tokens.filter(token => !relevance([token], card.title, metadata))) || card.summary
      if (matches.length === limit) { capped = true; break scan }
      result.counts[card.type] = (result.counts[card.type] || 0) + 1
      const hit: EditionHit = {
        type: card.type, id: card.sourceId, title: card.title, subtitle: '', url: card.path, image: card.cover || '',
        score, snippet, access: 'PUBLIC', rating: rating && rating.count ? rating : null,
      }
      matches.push({ hit, published: card.publishedAt.getTime() })
    }
  }
  matches.sort((a, b) =>
    (facets.sort === 'newest' ? b.published - a.published
      : facets.sort === 'rating' ? (b.hit.rating?.average || 0) - (a.hit.rating?.average || 0)
        : b.hit.score - a.hit.score)
    || b.published - a.published || a.hit.type.localeCompare(b.hit.type) || a.hit.id - b.hit.id,
  )
  const totalPages = Math.ceil(matches.length / PAGE_SIZE)
  const page = suggestion ? 1 : Math.min(Math.max(1, Math.floor(Number(input.page)) || 1), Math.max(1, totalPages))
  const hits = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(match => match.hit)
  if (!suggestion && !facets.rated && facets.sort !== 'rating') {
    const refs = hits.flatMap(hit => isItemType(hit.type) ? [{ type: hit.type, id: hit.id }] : [])
    const ratings = refs.length ? await ratingsOfItems(refs).catch(() => null) : null
    for (const hit of hits) {
      if (!isItemType(hit.type)) continue
      const rating = ratings?.get(itemKey({ type: hit.type, id: hit.id }))
      hit.rating = rating?.count ? rating : null
    }
  }
  if (!suggestion && input.log !== false && (!input.page || Number(input.page) === 1)
    && !hasFacets(facets) && !types?.length && (!requestedType || requestedType === type)
    && (scope.includePages || scope.includePosts || scope.includeForms || scope.catalogTypes.length > 0)
    && !capped && candidates.length < RESULT_LOOKAHEAD) {
    void recordSearch(phrase, matches.length, { query, type, locale })
  }
  return {
    ...result, total: matches.length, totalPages, pages: totalPages, page, capped, hits,
  }
}
