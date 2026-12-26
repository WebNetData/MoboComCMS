import { coverage } from './coverage'
import { automaticDraftLocales } from './editions'
import { backgroundTranslationLocales } from './background-authority'
import { scheduledLegacyDocument } from './legacy-source'
import type { NextRequest } from 'next/server'
import { freeGenerationReady } from '@/modules/ai/server/generation'
import { isModuleEnabled } from '@/extensions/server/modules'
import { requirePerm } from '@/modules/identity/server/access'
import { db } from '@/platform/database/prisma'
import { err } from '@/platform/http/response'
import { isTranslationKind, isTranslationLocale, localizedPath, translationSlug } from '../../domain/publication-locales'
import { translationPermission } from './commands'
import { generationSourceDigest, reviewedSourceDigest, journalTranslationsOpen, postFields, sourceFields, translationSourceIsPublic } from './source'

export async function GET(req: NextRequest) {
  const search = req.nextUrl.searchParams
  const kind = search.get('kind'), locale = search.get('locale')
  const after = Number(search.get('after') || '0')
  const query = (search.get('q') || '').trim().slice(0, 120)
  const audit = search.get('view') === 'published'
  const review = search.get('view') === 'review'
  if (!isTranslationKind(kind) || !isTranslationLocale(locale) || !Number.isSafeInteger(after) || after < 0 || after > 2147483647) {
    return err('زبان، نوع محتوا یا صفحهٔ درخواست معتبر نیست.', 400)
  }
  if (!await requirePerm(req, translationPermission(kind))) return err('دسترسی مجاز نیست.', 403)
  if (kind === 'posts' && !await journalTranslationsOpen()) return err('مجله در دسترس نیست.', 404)

  if (search.get('view') === 'coverage') return coverage(kind, locale, after, query)
  if (search.get('view') === 'automatic' && !(await automaticDraftLocales()).includes(locale)) {
    return err('تهیهٔ خودکار پیش‌نویس برای این زبان فعال نیست.', 403)
  }
  const queued = search.get('view') === 'queue'
  const legacyOnly = search.get('view') === 'automatic' && (await backgroundTranslationLocales()).includes(locale)
  const where = {
    id: { gt: after }, status: 'PUBLISHED',
    translations: audit ? { some: { locale, publishedAt: { not: null } } } : review ? { some: { locale, publishedAt: null, document: { not: '' } } } : { none: { locale } },
    ...(legacyOnly && { editorFormat: { not: 'blocks-v1' } }),
    ...(query ? { title: { contains: query, mode: 'insensitive' as const } } : {}),
  }
  const orderBy = { id: 'asc' as const }
  const take = 21
  const candidates = kind === 'pages'
    ? await db.page.findMany({ where, orderBy, take, select: sourceFields })
    : await db.post.findMany({
      where: { ...where, access: 'PUBLIC', audienceGroups: '', publishedAt: { lte: new Date() } },
      orderBy, take, select: postFields,
    })
  const page = candidates.slice(0, 20)
  const live = audit && page.length ? await db.contentTranslation.findMany({
    where: { kind, locale, publishedAt: { not: null }, publicationUpdated: { not: null },
      ...(kind === 'pages' ? { pageId: { in: page.map(row => row.id) } } : { postId: { in: page.map(row => row.id) } }) },
    select: { postId: true, pageId: true, liveSlug: true, liveTitle: true, liveSummary: true, reviewedSource: true },
  }) : []
  const publication = (id: number, digest: string) => {
    const entry = live.find(row => (kind === 'posts' ? row.postId : row.pageId) === id)
    if (!entry || !translationSlug(entry.liveSlug)) return null
    return {
      path: localizedPath(locale, kind, entry.liveSlug), title: entry.liveTitle,
      hasSummary: !!entry.liveSummary.trim(), sourceChanged: digest !== entry.reviewedSource,
    }
  }
  const browserSources = legacyOnly ? page.filter(source => !scheduledLegacyDocument(source.content)) : page
  const items = (await Promise.all(browserSources.map(async source => await translationSourceIsPublic(source) ? {
    id: source.id, title: source.title, legacy: source.editorFormat !== 'blocks-v1',
    sourceVersion: generationSourceDigest(source),
    ...(queued && source.editorFormat !== 'blocks-v1' ? { reviewLegacy: !scheduledLegacyDocument(source.content) } : {}),
    ...(audit ? { publication: publication(source.id, reviewedSourceDigest(source)) } : {}),
  } : null))).filter(item => item !== null)
  const freeReady = !audit && !review && await isModuleEnabled('ai-assistant') && await freeGenerationReady().catch(() => false)
  return Response.json({ items, freeReady, nextAfter: candidates.length === take ? page.at(-1)?.id : null }, {
    headers: { 'cache-control': 'private, no-store' },
  })
}
