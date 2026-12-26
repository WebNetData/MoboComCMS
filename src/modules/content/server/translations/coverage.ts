import { db } from '@/platform/database/prisma'
import { translationSlug, type TranslationKind, type TranslationLocale } from '../../domain/publication-locales'
import { postFields, reviewedSourceDigest, sourceFields, translationSourceIsPublic } from './source'
import { siteEditions } from './editions'

// Called after the batch handler has checked section permission and module availability.
export async function coverage(kind: TranslationKind, locale: TranslationLocale, after: number, query: string) {
  const codes = [...new Set([locale, ...(await siteEditions()).codes])]
  const where = {
    id: { gt: after },
    status: 'PUBLISHED',
    ...(query ? { title: { contains: query, mode: 'insensitive' as const } } : {}),
  }
  const orderBy = { id: 'asc' as const }
  const candidates =
    kind === 'pages'
      ? await db.page.findMany({ where, orderBy, take: 21, select: sourceFields })
      : await db.post.findMany({
          where: { ...where, access: 'PUBLIC', audienceGroups: '', publishedAt: { lte: new Date() } },
          orderBy,
          take: 21,
          select: postFields,
        })
  const page = candidates.slice(0, 20)
  const sources = new Map(
    (await Promise.all(page.map(async (row) =>
      await translationSourceIsPublic(row) ? [row.id, reviewedSourceDigest(row)] as const : null,
    ))).filter(entry => entry !== null),
  )
  const ids = [...sources.keys()]
  const editions = ids.length
    ? await db.contentTranslation.findMany({
        where: {
          kind,
          locale: { in: codes },
          ...(kind === 'pages' ? { pageId: { in: ids } } : { postId: { in: ids } }),
        },
        select: {
          pageId: true,
          postId: true,
          locale: true,
          publishedAt: true,
          publicationUpdated: true,
          liveSlug: true,
          liveTitle: true,
          liveSummary: true,
          reviewedSource: true,
          paths: { select: { slug: true, kind: true, locale: true } },
        },
      })
    : []
  const counts = codes.map((code) => {
    const entries = editions.filter((row) => row.locale === code)
    const published = entries.filter(row =>
      row.publishedAt && row.publicationUpdated && translationSlug(row.liveSlug) && row.liveTitle.trim()
      && row.paths.some(path => path.slug === row.liveSlug && path.kind === kind && path.locale === code),
    )
    const current = published.filter(row => row.reviewedSource === sources.get((kind === 'pages' ? row.pageId : row.postId) ?? 0))
    return {
      code,
      live: current.length,
      stale: published.length - current.length,
      unpublished: entries.length - published.length,
      missing: ids.length - entries.length,
      incomplete: current.filter((row) => !row.liveSummary.trim()).length,
    }
  })
  return Response.json(
    { counts, total: ids.length, nextAfter: candidates.length === 21 ? page.at(-1)!.id : null },
    { headers: { 'cache-control': 'private, no-store' } },
  )
}
