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
  return output
})
