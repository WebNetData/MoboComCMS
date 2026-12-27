import { catalogList } from './catalog'
import { cache } from 'react'
import { db } from '@/platform/database/prisma'
import { siteEditions } from './editions'
import { contentPath } from '@/shared/routing/aliases'
import { isTranslationKind, isTranslationLocale, localizedPath, publicationAlternates, translationSlug, type TranslationKind, type TranslationLocale } from '../../domain/publication-locales'
import { journalTranslationsOpen, publicPageFields, publicPostFields, translationSourceIsPublic, type PublicPageSource, type PublicPostSource } from './source'
import { createPublicationBodyReader } from './search-text'

const relations = { page: { select: publicPageFields }, post: { select: publicPostFields } } as const
const projection = { ...relations, kind: true, locale: true, liveSlug: true, liveTitle: true, liveSummary: true, publishedAt: true, publicationUpdated: true } as const
const registeredProjection = { ...projection, paths: { select: { slug: true } } } as const
type Candidate = {
  kind: string; locale: string; liveSlug: string; liveTitle: string; liveSummary: string;
  publishedAt: Date | null; publicationUpdated: Date | null; page: PublicPageSource | null; post: PublicPostSource | null
}

type RegisteredCandidate = Candidate & { paths: { slug: string }[] }

function registeredPublication(row: RegisteredCandidate) {
  return row.paths.some(path => path.slug === row.liveSlug) ? publicProjection(row) : null
}

const journalOpen = cache(journalTranslationsOpen)

const publicTranslationSources = () => [
  { page: { status: 'PUBLISHED' } },
  { post: { status: 'PUBLISHED', access: 'PUBLIC', audienceGroups: '', publishedAt: { lte: new Date() } } },
]

async function publicProjection(row: Candidate) {
  if (!row.publishedAt || !row.publicationUpdated || !isTranslationKind(row.kind) || !isTranslationLocale(row.locale) ||
      !translationSlug(row.liveSlug)) return null
  const source = row.kind === 'pages' ? row.page : row.post
  if (!source || (row.kind === 'posts' && !await journalOpen()) || !await translationSourceIsPublic(source)) return null
  return {
    sourceId: source.id,
    kind: row.kind, locale: row.locale, title: row.liveTitle, summary: row.liveSummary,
    slug: row.liveSlug, path: localizedPath(row.locale, row.kind, row.liveSlug),
    defaultPath: contentPath(row.kind === 'pages' ? 'page' : 'post', source.slug),
    cover: row.post?.cover,
    publishedAt: row.publishedAt, updatedAt: row.publicationUpdated,
  }
}

export async function publicationSearchCards(locale: TranslationLocale, ids: number[], fields: 'metadata' | 'body') {
  if (!ids.length || !(await siteEditions()).codes.includes(locale)) return []
  const rows = await db.contentTranslation.findMany({
    where: { id: { in: ids }, locale, publishedAt: { not: null } },
    select: { ...projection, id: true, liveDocument: fields === 'body', paths: { where: { locale }, select: { slug: true, kind: true } } },
  })
  const canonical = rows.filter(row => row.paths.some(path => path.slug === row.liveSlug && path.kind === row.kind))
  const textOf = fields === 'body' ? createPublicationBodyReader() : null
  const visible = await Promise.all(canonical.map(async row => {
    const entry = await publicProjection(row)
    return entry ? { ...entry, body: textOf ? textOf(row.liveDocument) : '', editionId: row.id } : null
  }))
  return visible.filter(row => row !== null)
}

export const readLocalizedPublication = cache(async (kind: TranslationKind, locale: TranslationLocale, input: string) => {
  const slug = translationSlug(input)
  if (!slug || !(await siteEditions()).codes.includes(locale)) return null
  const row = await db.contentTranslationPath.findUnique({
    where: { kind_locale_slug: { kind, locale, slug } },
    select: { translation: { select: { ...projection, id: true, liveDocument: true } } },
  })
  if (!row) return null
  const entry = await publicProjection(row.translation)
  if (!entry) return null
  const translations = await translationLinks(kind, row.translation.page?.id ?? row.translation.post!.id)
  return { ...entry, alternates: publicationAlternates(entry.defaultPath, { ...translations, [locale]: entry.path }),
    document: row.translation.liveDocument, id: row.translation.id, redirect: input !== entry.slug }
})

/** Use the same publication and address eligibility as the public document inventory. */
export async function publishedDocumentWindow(after: number, limit: number, scope?: { locale: TranslationLocale; kind?: TranslationKind }) {
  const { codes } = await siteEditions()
  const locales = scope ? codes.filter(locale => locale === scope.locale) : codes
  if (!locales.length) return { entries: [], next: null }
  const rows = await db.contentTranslation.findMany({
    where: { locale: { in: locales }, kind: scope?.kind, id: { gt: after }, publishedAt: { not: null }, OR: publicTranslationSources() },
    select: { ...registeredProjection, id: true, liveDocument: true }, orderBy: { id: 'asc' }, take: limit + 1,
  })
  const entries = await Promise.all(rows.slice(0, limit).map(async row => {
    const entry = await registeredPublication(row)
    return entry ? { ...entry, id: row.id, document: row.liveDocument } : null
  }))
  return { entries: entries.filter(entry => entry !== null), next: rows.length > limit ? rows[limit - 1].id : null }
}

/** Match by source id, including featured stories older than the index window. */
export const englishStoryCards = cache(async (ids: number[]) => {
  const cards = new Map<number, { title: string; summary: string; path: string }>()
  if (!ids.length || !(await siteEditions()).codes.includes('en')) return cards
  const rows = await db.contentTranslation.findMany({
    where: { postId: { in: ids }, kind: 'posts', locale: 'en', publishedAt: { not: null } }, select: registeredProjection,
  }).catch(() => [])
  for (const entry of await Promise.all(rows.map(registeredPublication))) {
    if (entry) cards.set(entry.sourceId, { title: entry.title, summary: entry.summary, path: entry.path })
  }
  return cards
})

async function translationLinksForSources(kind: TranslationKind, ids: number[]) {
  const links = new Map<number, Record<string, string>>()
  if (!ids.length) return links
  const { codes } = await siteEditions()
  if (!codes.length) return links
  const rows = await db.contentTranslation.findMany({
    where: { kind, locale: { in: codes }, publishedAt: { not: null }, ...(kind === 'pages' ? { pageId: { in: ids } } : { postId: { in: ids } }) },
    select: registeredProjection,
  })
  for (let offset = 0; offset < rows.length; offset += 20) {
    const group = await Promise.all(rows.slice(offset, offset + 20).map(registeredPublication))
    for (const entry of group) {
      if (!entry) continue
      const languages = links.get(entry.sourceId) ?? {}
      languages[entry.locale] = entry.path
      links.set(entry.sourceId, languages)
    }
  }
  return links
}

export const translationLinks = cache(async (kind: TranslationKind, id: number): Promise<Record<string, string>> => {
  const links = await translationLinksForSources(kind, [id]).catch(() => null)
  return links?.get(id) ?? {}
})

export const listLocalizedPublications = cache(async (locale?: TranslationLocale, kind?: TranslationKind, limit = 60) => {
  const { codes } = await siteEditions()
  if (!codes.length || (locale && !codes.includes(locale))) return []
  const rows = await db.contentTranslation.findMany({
    where: { locale: locale || { in: codes }, kind, publishedAt: { not: null }, OR: publicTranslationSources() },
    orderBy: [{ publicationUpdated: 'desc' }, { id: 'desc' }], take: limit, select: registeredProjection,
  }).catch(() => [])
  const output: NonNullable<Awaited<ReturnType<typeof publicProjection>>>[] = []
  for (let offset = 0; offset < rows.length; offset += 20) {
    const batch = await Promise.all(rows.slice(offset, offset + 20).map(registeredPublication))
    output.push(...batch.filter(entry => entry !== null))
  }
  if(kind) return output
  const catalog=await catalogList(locale,limit)
  return [...output,...catalog].sort((a,b)=>b.updatedAt.getTime()-a.updatedAt.getTime()).slice(0,limit)
})

export async function nextDocumentSitemapId(locale: TranslationLocale, kind: TranslationKind, after: number) {
  if (!(await siteEditions()).codes.includes(locale) || (kind === 'posts' && !await journalOpen())) return null
  let cursor = after
  const visibility = publicTranslationSources()
  while (true) {
    const rows = await db.contentTranslation.findMany({
      where: { kind, locale, id: { gt: cursor }, publishedAt: { not: null }, OR: visibility },
      orderBy: { id: 'asc' }, take: 32, select: { id: true, ...registeredProjection },
    })
    const visible = await Promise.all(rows.map(registeredPublication))
    const first = visible.findIndex(entry => entry !== null)
    if (first !== -1) return rows[first].id
    if (rows.length < 32) return null
    cursor = rows[rows.length - 1].id
  }
}

export async function documentSitemapRows(locale: TranslationLocale, kind: TranslationKind, after: number, through: number) {
  if (!(await siteEditions()).codes.includes(locale) || (kind === 'posts' && !await journalOpen())) return []
  const rows = await db.contentTranslation.findMany({
    where: { kind, locale, id: { gt: after, lte: through }, publishedAt: { not: null }, OR: publicTranslationSources() },
    select: registeredProjection, orderBy: { id: 'asc' },
  })
  return indexedPublications(locale, kind, rows)
}

async function indexedPublications(locale: TranslationLocale, kind: TranslationKind, rows: RegisteredCandidate[]) {
  const output: (NonNullable<Awaited<ReturnType<typeof publicProjection>>> & { links: Record<string, string> })[] = []
  for (let offset = 0; offset < rows.length; offset += 20) {
    const entries = (await Promise.all(rows.slice(offset, offset + 20).map(registeredPublication))).filter(entry => entry !== null)
    const links = await translationLinksForSources(kind, entries.map(entry => entry.sourceId))
    for (const entry of entries) {
      const languages = links.get(entry.sourceId)
      if (languages?.[locale] === entry.path) output.push({ ...entry, links: languages })
    }
  }
  return output
}

/** Only return former addresses of a source that is still public at the sampled canonical URL. */
export async function publishedRedirectPaths(locale: TranslationLocale, kind: TranslationKind, id: number, canonical: string) {
  if (!(await siteEditions()).codes.includes(locale)) return []
  const row = await db.contentTranslation.findFirst({
    where: { id, kind, locale, publishedAt: { not: null }, OR: publicTranslationSources() },
    select: registeredProjection,
  })
  if (!row || (await registeredPublication(row))?.path !== canonical) return []
  return row.paths.filter(({ slug }) => slug !== row.liveSlug && translationSlug(slug) === slug)
    .map(({ slug }) => localizedPath(locale, kind, slug)).sort()
}

export async function sampleDocumentSitemapRows(locale: TranslationLocale, kind: TranslationKind, limit: number, after = 0) {
  if (!(await siteEditions()).codes.includes(locale) || (kind === 'posts' && !await journalOpen())) return { entries: [], next: null }
  const rows = await db.contentTranslation.findMany({
    where: { kind, locale, id: { gt: after }, publishedAt: { not: null }, OR: publicTranslationSources() },
    select: { id: true, ...registeredProjection }, orderBy: { id: 'asc' }, take: limit + 1,
  })
  return {
    entries: await indexedPublications(locale, kind, rows.slice(0, limit)),
    next: rows.length > limit ? rows[limit - 1].id : null,
  }
}

/** Navigation is based on visible editions, never on a draft or a configured locale alone. */
export const publishedIndexes = cache(async (postsOnly = false) => {
  const { codes } = await siteEditions()
  const paths: Record<string, string> = {}
  if (!codes.length) return paths
  const kind = postsOnly ? 'posts' : undefined
  const candidates = await db.contentTranslation.findMany({
    where: { publishedAt: { not: null }, kind, locale: { in: codes } },
    distinct: ['locale'], select: { locale: true },
  }).catch(() => [])
  const available = new Set(candidates.map(item => item.locale))
  if(!postsOnly){
    const editions=await db.catalogEdition.findMany({where:{publishedAt:{not:null},locale:{in:codes}},distinct:['locale'],select:{locale:true}})
    for(const row of editions) available.add(row.locale)
  }
  const visibleCodes = codes.filter(code => available.has(code))
  for (let offset = 0; offset < visibleCodes.length; offset += 4) {
    const batch = visibleCodes.slice(offset, offset + 4)
    const views = await Promise.all(batch.map(async code => {
      // One visible entry establishes availability. If access rules hide it,
      // check the same bounded window that the public index would render.
      const first = await listLocalizedPublications(code, kind, 1)
      return first.length ? first : listLocalizedPublications(code, kind)
    }))
    batch.forEach((code, index) => {
      if (views[index].length) paths[code] = '/' + code + (postsOnly ? '/blog' : '')
    })
  }
  return paths
})
