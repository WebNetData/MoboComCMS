import { db } from '@/platform/database/prisma'
import { translationSlug, type TranslationKind, type TranslationLocale } from '../../domain/publication-locales'
import { publicPageFields, publicPostFields, translationSourceIsPublic } from './source'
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
      ? await db.page.findMany({ where, orderBy, take: 21, select: publicPageFields })
      : await db.post.findMany({
          where: { ...where, access: 'PUBLIC', audienceGroups: '', publishedAt: { lte: new Date() } },
          orderBy,
          take: 21,
          select: publicPostFields,
        })
  const page = candidates.slice(0, 20)
  const ids = (
    await Promise.all(page.map(async (row) => ((await translationSourceIsPublic(row)) ? row.id : null)))
  ).filter((id) => id !== null)
  const editions = ids.length
    ? await db.contentTranslation.findMany({
        where: {
          kind,
          locale: { in: codes },
          ...(kind === 'pages' ? { pageId: { in: ids } } : { postId: { in: ids } }),
        },
        select: {
          locale: true,
          publishedAt: true,
          publicationUpdated: true,
          liveSlug: true,
          liveTitle: true,
          liveSummary: true,
        },
      })
    : []
  const counts = codes.map((code) => {
    const entries = editions.filter((row) => row.locale === code)
    const live = entries.filter(
      (row) => row.publishedAt && row.publicationUpdated && translationSlug(row.liveSlug) && row.liveTitle.trim(),
    )
    return {
      code,
      live: live.length,
      unpublished: entries.length - live.length,
      missing: ids.length - entries.length,
      incomplete: live.filter((row) => !row.liveSummary.trim()).length,
    }
  })
  return Response.json(
    { counts, total: ids.length, nextAfter: candidates.length === 21 ? page.at(-1)!.id : null },
    { headers: { 'cache-control': 'private, no-store' } },
  )
}
