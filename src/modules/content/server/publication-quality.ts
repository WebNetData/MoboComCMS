import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { catalogPublicationIssues } from '@/modules/catalog/server/quality'
import { JOURNAL_HEALTH, postIssues } from '@/modules/journal/domain/journal'
import { mediaPublicationIssues } from '@/modules/media/domain/publication'
import type { PublicationIssue, PublicationQualityRow, PublicationSection, PublicationStatus } from '@/modules/content/domain/publication-quality'

const pageSize = 24
type UnlinkedIssue = Omit<PublicationIssue, 'href'>

const journalAnchors: Record<string, string> = { cover: 'cms-field-cover', excerpt: 'cms-field-excerpt', category: 'cms-field-categoryIds', short: 'cms-field-content' }
const gameAnchors: Record<string, string> = { cover: 'media', requirements: 'requirements', links: 'download' }
const productAnchors: Record<string, string> = { photo: 'sa-media', price: 'sa-pricing', specifications: 'sa-attributes', variants: 'sa-attributes', files: 'sa-files', category: 'sa-categories', health: 'sa-inventory', warranty: 'sa-inventory' }
const productLabels = { photo: 'تصویر محصول', specifications: 'مشخصات محصول', price: 'قیمت معتبر', variants: 'تنوع ضروری', health: 'گزارش سلامت', warranty: 'ضمانت' }

const editHref = (section: PublicationSection, id: number) => {
  switch (section) {
    case 'magazine': return '/admin/posts?edit=' + id
    case 'movies':
    case 'series': return '/admin/cinema/titles?edit=' + id
    case 'games': return '/admin/games/' + id
    case 'software': return '/admin/software/titles?edit=' + id
    case 'store': return '/admin/store/products/' + id
  }
}

function issueAnchor(section: PublicationSection, key: string) {
  if (section === 'magazine') return journalAnchors[key] ?? 'cms-field-' + key
  if (section === 'games') return gameAnchors[key] ?? 'info'
  if (section === 'store') return productAnchors[key] ?? 'sa-general'
  return 'mx-field-' + (key === 'episodeLinks' ? 'seasons' : key)
}

function rowView(section: PublicationSection, row: { id: number; title: string }, state: string, issues: UnlinkedIssue[]): PublicationQualityRow {
  const href = editHref(section, row.id)
  return {
    id: row.id, title: row.title, state, editHref: href,
    issues: issues.map(issue => ({ ...issue, href: href + '#' + issueAnchor(section, issue.key) })),
  }
}

function incomplete(key: string, label: string, required = false): UnlinkedIssue {
  return { key, label, required }
}

function stateOf(row: { status: string; publishedAt: Date }, now: Date) {
  return row.status === 'PUBLISHED' && row.publishedAt > now ? 'SCHEDULED' : row.status
}

type Scope = { status: PublicationStatus; before?: number; authorId: number | null; now: Date }

function mediaWhere(scope: Scope) {
  return {
    ...(scope.before && { id: { lt: scope.before } }),
    ...(scope.authorId !== null && { createdById: scope.authorId }),
    ...(scope.status === 'published' ? { status: 'PUBLISHED', publishedAt: { lte: scope.now } } : {
      OR: [{ status: 'DRAFT' }, { status: 'PUBLISHED', publishedAt: { gt: scope.now } }],
    }),
  }
}

const query = { orderBy: { id: 'desc' as const }, take: pageSize + 1 }

async function journalRows(scope: Scope) {
  const rows = await db.post.findMany({
    ...query,
    where: {
      ...(scope.before && { id: { lt: scope.before } }),
      ...(scope.authorId !== null && { authorId: scope.authorId }),
      ...(scope.status === 'published' ? { status: 'PUBLISHED', publishedAt: { lte: scope.now } } : {
        OR: [{ status: { in: ['DRAFT', 'PENDING'] } }, { status: 'PUBLISHED', publishedAt: { gt: scope.now } }],
      }),
    },
    select: { id: true, title: true, status: true, publishedAt: true, cover: true, excerpt: true, content: true, categoryId: true, _count: { select: { categories: true } } },
  })
  return rows.map(row => rowView('magazine', row, stateOf(row, scope.now), [
    ...(!row.title.trim() ? [incomplete('title', 'عنوان نوشته', true)] : []),
    ...postIssues({ ...row, categories: row._count.categories + (row.categoryId ? 1 : 0) }).map(key => incomplete(key, JOURNAL_HEALTH[key], true)),
  ]))
}

async function productRows(scope: Scope) {
  const rows = await db.product.findMany({
    ...query,
    where: {
      ...(scope.before && { id: { lt: scope.before } }),
      ...(scope.status === 'published' ? { active: true, approval: 'APPROVED' } : { OR: [{ active: false }, { approval: { not: 'APPROVED' } }] }),
    },
    select: {
      id: true, name: true, active: true, approval: true, kind: true, digitalMode: true, description: true, shortDescription: true,
      image: true, gallery: true, condition: true, healthReport: true, warranty: true, priceMinor: true, specifications: true, categoryId: true,
      category: { select: { attributeGroup: { select: { fields: true } } } },
      variants: { where: { active: true }, select: { id: true }, take: 1 },
      _count: { select: { extraCategories: true, files: { where: { active: true } } } },
    },
  })
  return rows.map(row => {
    const issues = catalogPublicationIssues(row).map(key => incomplete(key, productLabels[key], true))
    if (!row.name.trim()) issues.push(incomplete('title', 'نام محصول', true))
    if (!row.categoryId && !row._count.extraCategories) issues.push(incomplete('category', 'دسته‌بندی محصول'))
    if (!row.shortDescription.trim() && !row.description.replace(/<[^>]*>/g, '').trim()) issues.push(incomplete('description', 'معرفی محصول'))
    if (row.kind === 'VIRTUAL' && row.digitalMode === 'FILES' && !row._count.files) issues.push(incomplete('files', 'فایل فعال تحویل محصول', true))
    return rowView('store', { id: row.id, title: row.name }, row.approval !== 'APPROVED' ? row.approval : row.active ? 'PUBLISHED' : 'DRAFT', issues)
  })
}

type MediaSection = Exclude<PublicationSection, 'magazine' | 'store'>

async function mediaRows(section: MediaSection, scope: Scope) {
  const where = mediaWhere(scope)
  const basicSelect = { id: true, title: true, status: true, publishedAt: true, summary: true } as const
  const raw = section === 'games'
    ? await db.gameTitle.findMany({ ...query, where, select: { ...basicSelect, cover: true, platforms: true, requirements: true, releaseDate: true } })
    : section === 'software'
      ? await db.softwareTitle.findMany({ ...query, where, select: { ...basicSelect, icon: true, platforms: true, version: true, size: true, content: true } })
      : await db.cinemaTitle.findMany({
          ...query, where: { ...where, kind: section === 'series' ? 'SERIES' : 'MOVIE' },
          select: { ...basicSelect, poster: true, genres: true, kind: true, seasons: { select: { episodes: { select: { id: true } } } } },
        })
  const owner = section === 'games' ? 'game' : section === 'software' ? 'software' : 'title'
  const type = owner === 'title' ? 'cinema-titles' : section
  const arms: Prisma.MediaLinkWhereInput[] = [{ ownerType: owner, ownerId: { in: raw.map(row => row.id) } }]
  const episodeIds = raw.flatMap(row => 'seasons' in row ? row.seasons.flatMap(season => season.episodes.map(episode => episode.id)) : [])
  if (episodeIds.length) arms.push({ ownerType: 'episode', ownerId: { in: episodeIds } })
  const [links, categories] = await Promise.all([
    db.mediaLink.groupBy({ by: ['ownerType', 'ownerId', 'disabled', 'kind'], where: { OR: arms }, _count: { _all: true } }),
    db.taxonomyAssignment.findMany({ where: { taxonomy: owner === 'title' ? 'cinema' : section, ownerId: { in: raw.map(row => row.id) } }, distinct: ['ownerId'], select: { ownerId: true } }),
  ])
  const withCategory = new Set(categories.map(row => row.ownerId))
  const linkCounts = new Map<string, { total: number; available: number }>()
  for (const link of links) {
    const key = link.ownerType + ':' + link.ownerId
    const counts = linkCounts.get(key) ?? { total: 0, available: 0 }
    counts.total += link._count._all
    if (!link.disabled && ['DOWNLOAD', 'STREAM'].includes(link.kind)) counts.available += link._count._all
    linkCounts.set(key, counts)
  }
  return raw.map(row => {
    const episodes = 'seasons' in row ? row.seasons.flatMap(season => season.episodes) : []
    const related = {
      links: linkCounts.get(owner + ':' + row.id)?.total ?? 0,
      seasons: 'seasons' in row ? row.seasons.length : 0,
      episodes: episodes.length,
      episodesWithoutLinks: episodes.filter(episode => !linkCounts.get('episode:' + episode.id)?.total).length,
    }
    const issues = mediaPublicationIssues(type, row, related).map(issue => incomplete(issue.key, issue.label, true))
    if (!withCategory.has(row.id)) issues.push(incomplete('terms', 'دسته‌بندی'))
    if (section !== 'series' && related.links > 0 && !linkCounts.get(owner + ':' + row.id)?.available)
      issues.push(incomplete('links', 'لینک فعال تماشا یا دانلود'))
    if (section === 'series' && episodes.some(episode => {
      const count = linkCounts.get('episode:' + episode.id)
      return Boolean(count?.total && !count.available)
    })) issues.push(incomplete('episodeLinks', 'لینک فعال در قسمت‌های سریال'))
    return rowView(section, row, stateOf(row, scope.now), issues)
  })
}

export async function readPublicationQuality(section: PublicationSection, args: Omit<Scope, 'now'>) {
  const scope = { ...args, now: new Date() }
  const rows = await (section === 'magazine' ? journalRows(scope) : section === 'store' ? productRows(scope) : mediaRows(section, scope))
  const visible = rows.slice(0, pageSize)
  return { checked: visible.length, nextBefore: rows.length > pageSize ? visible.at(-1)?.id ?? null : null, items: visible.filter(row => row.issues.length) }
}
