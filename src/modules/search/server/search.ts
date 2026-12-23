import { db } from '@/platform/database/prisma'
import { createReadStream } from 'node:fs'
import { appendFile, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { logEvent } from '@/platform/observability/logger'
import { isModuleEnabled } from '@/extensions/server/modules'
import { normalizePersian, relevance, searchTokens, searchableText } from '@/shared/text/persian'
import { isItemType } from '@/modules/content/domain/items'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'
import { searchIndexPage, enabledItemTypes, searchIndexCard, itemCards, type ItemCard } from '@/modules/content/server/registry'
import { recordSearch } from '@/modules/analytics/server/collect'
import { RankedWindow } from '@/modules/search/domain/ranked-window'
import { correctionFromTitle, persianKeyboardPhrase, typoCandidateTerms } from '@/modules/search/domain/typo-correction'
import { compareSearchBoundary, decodeSearchCursor, encodeSearchCursor, searchCursorScope } from './cursor'
import { NO_FACETS, facetKey, meetsRating, normalizeFacets, sinceDate, type SearchFacets, type SearchFacetInput } from '@/modules/search/domain/facets'
import { ratingsOfItems, dimensionRatingsOfItems, type ItemRating } from '@/modules/reviews/server/ratings'
import { hostingSearchOffers } from '@/modules/hosting/server/search-offers'
import { searchPages } from '@/modules/site/server/search-pages'
import { searchForms } from '@/modules/forms/server/search-forms'
import { availableSearchTypes, SEARCH_TYPES, type SearchType } from '@/modules/search/domain/types'
export { SEARCH_TYPES } from '@/modules/search/domain/types'

type SearchRef = { type: SearchType; id: number }
type SearchCard = Omit<ItemCard, 'type'> & { type: SearchType }

async function hostingCards(input: Parameters<typeof hostingSearchOffers>[0]): Promise<SearchCard[]> {
  return (await hostingSearchOffers(input)).map(offer => ({
    ...offer, type: 'hosting-plan', access: 'PUBLIC', image: '',
  }))
}

async function publicationCards(type: 'page' | 'form', input: Parameters<typeof searchPages>[0]) {
  const { cards, next } = await (type === 'page' ? searchPages(input) : searchForms(input))
  const items: SearchCard[] = cards.map(card => ({
    ...card, type, access: 'PUBLIC', image: '', subtitle: '', keywords: '', popularity: 0,
  }))
  return { items, next }
}

async function searchTypes(closed: ReadonlySet<string> = new Set()): Promise<SearchType[]> {
  const [types, hosting, forms] = await Promise.all([enabledItemTypes(), isModuleEnabled('hosting'), isModuleEnabled('forms')])
  return availableSearchTypes(types, forms, hosting, closed)
}

async function currentCards(rows: { itemType: string; itemId: number }[]): Promise<Map<string, SearchCard>> {
  const refs = rows.flatMap(row => isItemType(row.itemType) ? [{ type: row.itemType, id: row.itemId }] : [])
  const idsFor = (type: SearchType) => rows.filter(row => row.itemType === type).map(row => row.itemId)
  const [items, offers, pages, forms] = await Promise.all([
    itemCards(refs),
    hostingCards({ ids: idsFor('hosting-plan') }),
    publicationCards('page', { ids: idsFor('page') }),
    publicationCards('form', { ids: idsFor('form') }),
  ])
  return new Map<string, SearchCard>([...items, ...[...offers, ...pages.items, ...forms.items].map(card => [`${card.type}:${card.id}`, card] as const)])
}

/**
 * Site-wide search over one denormalized table (SearchDocument). Documents hold
 * Persian-normalized text so a plain `contains` works on SQLite and PostgreSQL;
 * ranking happens in bounded memory as matching rows are paged. The index rebuilds
 * itself when it is older than STALE_MS and is patched on content saves.
 */

const STALE_MS = 10 * 60_000
const INDEXED_AT = 'search.indexedAt'
const SUGGESTION_CANDIDATES = 400
const INDEX_PAGE_SIZE = 500
export const PAGE_SIZE = 20
const MAX_PAGE = 50
const MAX_TOP_HITS = PAGE_SIZE * MAX_PAGE
/**
 * A search stops reading after this many matches of the list asked for (owner, 2026-10-20). The index is read newest
 * published first, so a very common word ranks its most recent matches, and the answer says it stopped (`capped`).
 * Every match costs a card check and ranking; reading them all took seconds on a 100,000-document index.
 */
export const MAX_SCANNED_MATCHES = 5000

const toDocument = (item: SearchCard) => ({
  itemType: item.type, itemId: item.id, title: item.title.slice(0, 300), subtitle: item.subtitle.slice(0, 300),
  text: searchableText(item.title, item.subtitle, item.keywords, item.summary),
  url: item.url, image: item.image.slice(0, 1000), access: item.access,
  boost: Math.min(1_000_000, Math.max(0, Math.round(item.popularity))), publishedAt: item.publishedAt,
})

async function indexPage(type: SearchType, afterId: number) {
  const batch = { afterId, take: INDEX_PAGE_SIZE }
  if (type === 'page' || type === 'form') return publicationCards(type, batch)
  const items = type === 'hosting-plan'
    ? await hostingCards(batch)
    : await searchIndexPage(type, afterId, batch.take)
  return { items, next: items.length === batch.take ? items[items.length - 1].id : null }
}

let rebuilding: Promise<number> | null = null

/** Rebuilds the whole index (single flight). Returns the number of documents. */
export function rebuildSearchIndex(): Promise<number> {
  rebuilding ??= (async () => {
    let directory = ''
    try {
      const types = await searchTypes()
      directory = await mkdtemp(join(tmpdir(), 'mobocom-search-'))
      const file = join(directory, 'documents.ndjson')
      await writeFile(file, '')
      let count = 0
      for (const type of types) {
        let cursor = 0
        for (;;) {
          const { items, next } = await indexPage(type, cursor)
          if (items.some((item, index) => item.id <= (index ? items[index - 1].id : cursor))
            || (next !== null && (next <= cursor || next < (items.at(-1)?.id ?? 0)))) {
            throw new Error(`Search index page is not ordered: ${type}`)
          }
          if (items.length) {
            await appendFile(file, `${items.map(item => JSON.stringify(toDocument(item))).join('\n')}\n`)
            count += items.length
          }
          if (next === null) break
          cursor = next
        }
      }
      await db.$transaction(async (tx) => {
        await tx.searchDocument.deleteMany({})
        let batch: ReturnType<typeof toDocument>[] = []
        const lines = createInterface({ input: createReadStream(file), crlfDelay: Infinity })
        try {
          for await (const line of lines) {
            const row = JSON.parse(line) as Omit<ReturnType<typeof toDocument>, 'publishedAt'> & { publishedAt: string }
            batch.push({ ...row, publishedAt: new Date(row.publishedAt) })
            if (batch.length === INDEX_PAGE_SIZE) {
              await tx.searchDocument.createMany({ data: batch })
              batch = []
            }
          }
        } finally { lines.close() }
        if (batch.length) await tx.searchDocument.createMany({ data: batch })
        await tx.setting.upsert({ where: { key: INDEXED_AT }, create: { key: INDEXED_AT, value: new Date().toISOString() }, update: { value: new Date().toISOString() } })
      }, { timeout: Math.min(300_000, Math.max(60_000, Math.ceil(count / 500) * 500)) })
      return count
    } finally {
      if (directory) await rm(directory, { recursive: true, force: true }).catch((error) => logEvent('warn', 'search.temp_cleanup_failed', { error }))
      rebuilding = null
    }
  })()
  return rebuilding
}

/** Rebuilds in the background when the index is stale; waits only when it is empty. */
async function ensureFreshIndex() {
  const row = await db.setting.findUnique({ where: { key: INDEXED_AT } }).catch(() => null)
  const age = row ? Date.now() - new Date(row.value).getTime() : Infinity
  if (age < STALE_MS) return row!.value
  const task = rebuildSearchIndex().catch((error) => { logEvent('error', 'search.rebuild_failed', { error }); return 0 })
  if (!row) {
    await task
    return (await db.setting.findUnique({ where: { key: INDEXED_AT } }).catch(() => null))?.value || ''
  }
  return row.value
}

/** Updates (or removes) one item right after it is saved, published or deleted. */
export async function reindexItem(ref: SearchRef) {
  try {
    const item = await currentIndexCard(ref)
    if (!item) await db.searchDocument.deleteMany({ where: { itemType: ref.type, itemId: ref.id } })
    else {
      const data = toDocument(item)
      await db.searchDocument.upsert({ where: { itemType_itemId: { itemType: ref.type, itemId: ref.id } }, create: data, update: data })
    }
  } catch (error) {
    logEvent('error', 'search.reindex_failed', { ref: `${ref.type}:${ref.id}`, error })
  }
}

async function currentIndexCard(ref: SearchRef) {
  if (ref.type === 'page' || ref.type === 'form') return (await publicationCards(ref.type, { ids: [ref.id] })).items[0]
  if (ref.type === 'hosting-plan') return await isModuleEnabled('hosting') && (await hostingCards({ ids: [ref.id] }))[0]
  return searchIndexCard({ type: ref.type, id: ref.id })
}

export type SearchHit = { type: SearchType; id: number; title: string; subtitle: string; url: string; image: string; access: string; score: number; snippet: string; rating: ItemRating | null }
export type SearchResult = { facets: SearchFacets; query: string; tokens: string[]; type: SearchType | 'all'; hits: SearchHit[]; total: number; page: number; pages: number; capped: boolean; counts: Partial<Record<SearchType, number>>; totalPages: number; nextCursor: string | null; previousCursor: string | null; cursorReset: boolean }
type RankedCandidate = { row: { id: number; itemType: string; itemId: number; title: string; text: string; boost: number; publishedAt: Date }; card: SearchCard; score: number; orderScore: number; orderPublishedAt: number }

const boundary = (candidate: RankedCandidate) => ({ score: candidate.orderScore, publishedAt: candidate.orderPublishedAt, boost: candidate.row.boost, id: candidate.row.id })
const byRank = (a: RankedCandidate, b: RankedCandidate) => compareSearchBoundary(boundary(a), boundary(b))

/** A short piece of the indexed text around the first matching token. */
function snippet(text: string, tokens: string[]): string {
  const words = text.split(' ')
  const at = words.findIndex((word) => tokens.some((token) => word.includes(token)))
  if (at < 0) return ''
  return words.slice(Math.max(0, at - 8), at + 18).join(' ')
}

export async function searchSite(input: { q: unknown; type?: unknown; page?: unknown; cursor?: unknown; log?: boolean; suggestion?: boolean; facets?: SearchFacetInput | null }): Promise<SearchResult> {
  const query = String(input.q ?? '').trim().slice(0, 100)
  const tokens = searchTokens(query)
  // A section in maintenance is not offered to a search: its pages would answer with the notice.
  const closed = await closedSectionPlugins()
  const types = await searchTypes(closed)
  const type = types.find(type => type === input.type) || 'all'
  const page = Math.max(1, Math.min(MAX_PAGE, Math.floor(Number(input.page) || 1)))
  // Autocomplete is never narrowed: it answers what is typed.
  const facets = input.suggestion ? NO_FACETS : normalizeFacets(input.facets)
  const empty: SearchResult = { facets, query, tokens, type, hits: [], total: 0, page: 1, pages: 0, capped: false, counts: {}, totalPages: 0, nextCursor: null, previousCursor: null, cursorReset: false }
  if (!tokens.length || !await isModuleEnabled('search')) return empty
  const epoch = await ensureFreshIndex()
  // A page cursor belongs to the facets it was made under: with other facets it is another list.
  const narrowed = facetKey(facets)
  const scope = searchCursorScope(normalizePersian(query), narrowed ? `${type}|${narrowed}` : type, epoch)
  const cursorRequested = !input.suggestion && input.cursor != null
  const cursor = cursorRequested ? decodeSearchCursor(input.cursor, scope) : null
  const cursorReset = cursorRequested && !cursor

  const queryTypes = input.suggestion && type !== 'all' ? [type] : types
  const now = new Date()
  const since = sinceDate(facets, now)
  const where = {
    itemType: { in: queryTypes }, publishedAt: { lte: now, ...(since ? { gte: since } : {}) }, AND: tokens.map((token) => ({ text: { contains: token } })),
    ...(facets.access ? { access: facets.access === 'members' ? 'MEMBERS' : { not: 'MEMBERS' } } : {}),
  }
  const phrase = normalizePersian(query)
  const counts: Partial<Record<SearchType, number>> = {}
  const top = new RankedWindow<RankedCandidate>(cursor ? PAGE_SIZE : MAX_TOP_HITS, cursor?.direction === 'before' ? (a, b) => -byRank(a, b) : byRank)
  let eligible = 0
  let matchedTotal = 0
  let capped = false
  // Newest published first: when a search stops at MAX_SCANNED_MATCHES, what it has read is the most recent part.
  let after: { publishedAt: Date; id: number } | null = null
  scan: while (true) {
    // Autocomplete retains a small popularity sample to stay responsive on each keystroke.
    const rows = input.suggestion
      ? await db.searchDocument.findMany({ where, orderBy: { boost: 'desc' }, take: SUGGESTION_CANDIDATES })
      : await db.searchDocument.findMany({
        where: after ? { AND: [where, { OR: [{ publishedAt: { lt: after.publishedAt } }, { publishedAt: after.publishedAt, id: { lt: after.id } }] }] } : where,
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }], take: INDEX_PAGE_SIZE,
      })
    if (!rows.length) break
    // Recheck current source visibility because SearchDocument can lag a publication change.
    const publicCards = await currentCards(rows)
    // Ratings are asked of their owners for this batch only, and only when the search is narrowed by them.
    const refs = [...publicCards.values()].flatMap(card => isItemType(card.type) ? [{ type: card.type, id: card.id }] : [])
    const [rated, dimensions] = await Promise.all([
      facets.rated || facets.sort === 'rating' ? ratingsOfItems(refs) : null,
      facets.dimension ? dimensionRatingsOfItems(refs, facets.dimension) : null,
    ])
    for (const indexed of rows) {
      // Checked before each further row (also one a cursor skips): the list asked for has its MAX_SCANNED_MATCHES.
      if (!input.suggestion && (type === 'all' ? matchedTotal : counts[type] || 0) >= MAX_SCANNED_MATCHES) { capped = true; break scan }
      const card = publicCards.get(`${indexed.itemType}:${indexed.itemId}`)
      if (!card) continue
      // Recheck mutable public text, including an opening post under moderation.
      const row = card.type === 'page' || card.type === 'form' || card.type === 'thread' ? { ...indexed, ...toDocument(card) } : indexed
      // The source decides who may open an item; the index can lag behind a change of it.
      if (facets.access && (card.access === 'MEMBERS') !== (facets.access === 'members')) continue
      if (rated && !meetsRating(rated.get(`${row.itemType}:${row.itemId}`), facets.rated)) continue
      if (dimensions && !meetsRating(dimensions.get(`${row.itemType}:${row.itemId}`), facets.dimensionMin || 4)) continue
      const relevanceScore = relevance(tokens, row.title, row.text, phrase)
      if (relevanceScore <= 0) continue
      matchedTotal++
      counts[card.type] = (counts[card.type] || 0) + 1
      if (type !== 'all' && row.itemType !== type) continue
      // Popularity breaks ties without drowning relevance (log scale, ≤ ~6 points).
      const score = relevanceScore + Math.log10(1 + row.boost)
      const candidate = { row, card, score, orderScore: facets.sort === 'newest' ? 0 : facets.sort === 'rating' ? rated?.get(`${row.itemType}:${row.itemId}`)?.average || 0 : score, orderPublishedAt: (facets.sort ? card.publishedAt : row.publishedAt).getTime() }
      const order = cursor ? compareSearchBoundary(boundary(candidate), cursor) : 0
      if (cursor && (cursor.direction === 'after' ? order <= 0 : order >= 0)) continue
      eligible++
      top.add(candidate)
    }
    if (input.suggestion || rows.length < INDEX_PAGE_SIZE) break
    const last: { publishedAt: Date; id: number } = rows[rows.length - 1]
    after = { publishedAt: last.publishedAt, id: last.id }
  }
  const total = type === 'all' ? matchedTotal : (counts[type] || 0)
  // The API has always accepted at most 50 pages; report the reachable window.
  const totalPages = Math.ceil(total / PAGE_SIZE)
  const pages = cursor ? totalPages : Math.min(MAX_PAGE, totalPages)
  const current = cursor ? cursor.page : Math.min(cursorReset ? 1 : page, Math.max(1, pages))
  const ranked = top.sorted()
  if (cursor?.direction === 'before') ranked.reverse()
  const selected = cursor ? ranked : ranked.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  // Content can disappear between requests. Do not present a stale boundary as "no matches".
  if (cursor && !selected.length) {
    const refreshed = total > 0 ? await searchSite({ ...input, cursor: undefined, page: 1, log: false }) : { ...empty, counts }
    return { ...refreshed, cursorReset: true }
  }
  const canNext = cursor ? (cursor.direction === 'after' ? eligible > selected.length : true) : total > current * PAGE_SIZE
  const canPrevious = cursor ? (cursor.direction === 'before' ? eligible > selected.length : true) : current > 1
  const nextCursor = selected.length && canNext && !input.suggestion ? encodeSearchCursor({ ...boundary(selected[selected.length - 1]), direction: 'after', page: current + 1 }, scope) : null
  const previousCursor = selected.length && canPrevious && !input.suggestion ? encodeSearchCursor({ ...boundary(selected[0]), direction: 'before', page: Math.max(1, current - 1) }, scope) : null
  // What members think of what is shown: one question for the page, to both owners of ratings.
  const ratings = input.suggestion || !selected.length ? null : await ratingsOfItems(
    selected.flatMap(({ card }) => isItemType(card.type) ? [{ type: card.type, id: card.id }] : []),
  ).catch(() => null)
  const hits = selected.map(({ row, card, score }) => {
    const rating = ratings?.get(`${card.type}:${card.id}`)
    return {
      type: card.type, id: card.id, title: card.title, subtitle: card.subtitle, url: card.url, image: card.image, access: card.access,
      score: Math.round(score), snippet: snippet(row.text, tokens), rating: rating && rating.count > 0 ? rating : null,
    }
  })
  if (input.log !== false && !input.suggestion && page === 1 && !cursorRequested && !narrowed && !capped && epoch
    && (!input.type || input.type === type)) void recordSearch(phrase, total, { query, type, locale: 'fa' })
  return { facets, query, tokens, type, hits, total, page: current, pages, capped, counts, totalPages, nextCursor, previousCursor, cursorReset }
}

/**
 * Offers one explicit keyboard or spelling correction for the public search page.
 * Candidate lookup uses bounded text matches; current cards and the ordinary
 * search path recheck publication, module, maintenance and visibility rules.
 */
export async function suggestSearchCorrection(q: unknown, requestedType: unknown = 'all'): Promise<string | null> {
  const tokens = searchTokens(q)
  const terms = typoCandidateTerms(tokens)
  const keyboard = persianKeyboardPhrase(q)
  if ((!terms.length && !keyboard) || !await isModuleEnabled('search')) return null

  const closed = await closedSectionPlugins()
  const types = await searchTypes(closed)
  const type = types.find(type => type === requestedType) ?? null
  if (!type && SEARCH_TYPES.some(type => type === requestedType)) return null
  if (keyboard) {
    const normalized = normalizePersian(keyboard)
    const matches = await searchSite({ q: keyboard, type: type || undefined, log: false, suggestion: true })
    if ((!type || matches.type === type) && matches.hits.some(hit =>
      hit.access === 'PUBLIC' && ` ${normalizePersian(hit.title)} `.includes(` ${normalized} `),
    )) return keyboard
  }
  if (!terms.length) return null
  const rows = await db.searchDocument.findMany({
    where: {
      itemType: { in: type ? [type] : types },
      publishedAt: { lte: new Date() },
      OR: terms.map((term) => ({ text: { contains: term } })),
    },
    select: { itemType: true, itemId: true },
    orderBy: [{ boost: 'desc' }, { publishedAt: 'desc' }],
    take: SUGGESTION_CANDIDATES,
  })
  if (!rows.length) return null

  const cards = await currentCards(rows)
  const corrections = new Set<string>()
  for (const row of rows) {
    const card = cards.get(`${row.itemType}:${row.itemId}`)
    if (!card) continue
    const correction = correctionFromTitle(tokens, normalizePersian(card.title))
    if (correction) corrections.add(correction)
    if (corrections.size > 1) return null
  }

  const [correction] = corrections
  if (!correction) return null
  const verified = await searchSite({ q: correction, type: type || undefined, log: false })
  return (!type || verified.type === type) && verified.total > 0 ? correction : null
}

/** Autocomplete: the best few hits across all types. */
export async function suggest(q: unknown, only: readonly SearchType[] = []) {
  // Section search boxes ask for their own item types only (e.g. the cinema box → titles):
  // one ranked query per type, merged by score.
  const hits = only.length
    ? (await Promise.all(only.map((type) => searchSite({ q, type, log: false, suggestion: true })))).flatMap((result) => (result.type === 'all' ? [] : result.hits)).sort((a, b) => b.score - a.score)
    : (await searchSite({ q, log: false, suggestion: true })).hits
  return hits.slice(0, 8).map((hit) => ({ type: hit.type, title: hit.title, subtitle: hit.subtitle, url: hit.url, image: hit.image }))
}

/** `types=title,album` → the known item types in it. */
export function parseTypes(value: unknown): SearchType[] {
  return String(value ?? '').split(',').map((part) => part.trim()).filter((part): part is SearchType => SEARCH_TYPES.some(type => type === part)).slice(0, SEARCH_TYPES.length)
}
