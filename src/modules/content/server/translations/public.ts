import { catalogList } from './catalog'
import { cache } from 'react'
import { db } from '@/platform/database/prisma'
import { contentPath } from '@/shared/routing/aliases'
import { isTranslationKind, isTranslationLocale, localizedPath, publicationAlternates, translatedLocales, translationSlug, type TranslationKind, type TranslationLocale } from '../../domain/publication-locales'
import { journalTranslationsOpen, publicPageFields, publicPostFields, translationSourceIsPublic, type PublicPageSource, type PublicPostSource } from './source'

const relations = { page: { select: publicPageFields }, post: { select: publicPostFields } } as const
const projection = { ...relations, kind: true, locale: true, liveSlug: true, liveTitle: true, liveSummary: true, publishedAt: true, publicationUpdated: true } as const
type Candidate = {
  kind: string; locale: string; liveSlug: string; liveTitle: string; liveSummary: string;
  publishedAt: Date | null; publicationUpdated: Date | null; page: PublicPageSource | null; post: PublicPostSource | null
}

const journalOpen = cache(journalTranslationsOpen)

async function publicProjection(row: Candidate) {
  if (!row.publishedAt || !row.publicationUpdated || !isTranslationKind(row.kind) || !isTranslationLocale(row.locale)) return null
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

export const readLocalizedPublication = cache(async (kind: TranslationKind, locale: TranslationLocale, input: string) => {
  const slug = translationSlug(input)
  if (!slug) return null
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

/** Match by source id, including featured stories older than the index window. */
export const englishStoryCards = cache(async (ids: number[]) => {
  const cards = new Map<number, { title: string; summary: string; path: string }>()
  if (!ids.length) return cards
  const rows = await db.contentTranslation.findMany({
    where: { postId: { in: ids }, kind: 'posts', locale: 'en', publishedAt: { not: null } }, select: projection,
  }).catch(() => [])
  for (const entry of await Promise.all(rows.map(publicProjection))) {
    if (entry) cards.set(entry.sourceId, { title: entry.title, summary: entry.summary, path: entry.path })
  }
  return cards
})

export const translationLinks = cache(async (kind: TranslationKind, id: number): Promise<Record<string, string>> => {
  const rows = await db.contentTranslation.findMany({
    where: { publishedAt: { not: null }, ...(kind === 'pages' ? { pageId: id } : { postId: id }) }, select: projection,
  }).catch(() => [])
  const publicRows = await Promise.all(rows.map(publicProjection))
  return Object.fromEntries(publicRows.filter(entry => entry !== null).map(entry => [entry.locale, entry.path]))
})

export const listLocalizedPublications = cache(async (locale?: TranslationLocale, kind?: TranslationKind, limit = 60) => {
  const rows = await db.contentTranslation.findMany({
    where: { locale: locale || { in: [...translatedLocales] }, kind, publishedAt: { not: null }, OR: [
      { page: { status: 'PUBLISHED' } },
      { post: { status: 'PUBLISHED', access: 'PUBLIC', audienceGroups: '', publishedAt: { lte: new Date() } } },
    ] },
    orderBy: [{ publicationUpdated: 'desc' }, { id: 'desc' }], take: limit, select: projection,
  }).catch(() => [])
  const output: NonNullable<Awaited<ReturnType<typeof publicProjection>>>[] = []
  for (let offset = 0; offset < rows.length; offset += 20) {
    const batch = await Promise.all(rows.slice(offset, offset + 20).map(publicProjection))
    output.push(...batch.filter(entry => entry !== null))
  }
  if(kind) return output
  const catalog=await catalogList(locale,limit)
  return [...output,...catalog].sort((a,b)=>b.updatedAt.getTime()-a.updatedAt.getTime()).slice(0,limit)
})

/** Navigation is based on visible editions, never on a draft or a configured locale alone. */
export const publishedIndexes = cache(async (postsOnly = false) => {
  const kind = postsOnly ? 'posts' : undefined
  const candidates = await db.contentTranslation.findMany({
    where: { publishedAt: { not: null }, kind, locale: { in: [...translatedLocales] } },
    distinct: ['locale'], select: { locale: true },
  }).catch(() => [])
  const paths: Record<string, string> = {}
  const available = new Set(candidates.map(item => item.locale))
  if(!postsOnly){
    const editions=await db.catalogEdition.findMany({where:{publishedAt:{not:null}},distinct:['locale'],select:{locale:true}})
    for(const row of editions) available.add(row.locale)
  }
  const codes = translatedLocales.filter(code => available.has(code))
  for (let offset = 0; offset < codes.length; offset += 4) {
    const batch = codes.slice(offset, offset + 4)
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
