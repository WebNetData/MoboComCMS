import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { containsLiteral } from '@/shared/text/search'
import { getExtensionState } from '@/extensions/server/state'
import { moduleGuard, isModuleEnabled } from '@/extensions/server/modules'
import { publicAiReady } from '@/modules/ai/server/generation'
import { activeLists } from '@/modules/vocabulary/server/vocabulary'
import { cleanText, isKind, promptPolicy, PromptError } from '../domain/prompts'
import { audienceClause, opensAudience } from '@/modules/account/server/item-audience'
import { paywallView } from '@/modules/paywall/server/paywall'
import { getViewer } from '@/modules/membership/server/membership'

/** This is the only public source projection; protected text never crosses a server boundary. */
async function publicSource<T extends { id: number; content: string; example: string; defaults: string }>(row: T, viewer: { userId: number | null; member: boolean }) {
  const paywall = await paywallView(viewer, [{ ownerType: 'prompt', ownerId: row.id }])
  return paywall && !paywall.open ? { ...row, content: '', example: '', defaults: '{}', paywall } : { ...row, paywall }
}

export const publicTemplateWhere = () => ({ status: 'PUBLISHED', publishedAt: { lte: new Date() }, audienceGroups: '' })
export const templateAuthor = { id: true, name: true, telegramPhoto: true, userProfile: { select: { avatar: true } } } as const
// Public/studio DTO is an explicit projection: review notes and trash provenance stay in Admin.
const publicTemplateSelect = { id: true, slug: true, title: true, summary: true, kind: true, category: true, tags: true, content: true, example: true, defaults: true, showcase: true, status: true, featured: true, sortOrder: true, version: true, publishedAt: true, createdAt: true, updatedAt: true, createdById: true, createdBy: { select: templateAuthor } } as const
export async function policy(reader: Prisma.TransactionClient = db) {
  if (await moduleGuard('prompt-master', reader)) throw new PromptError('پرامپت مستر فعال نیست', 404)
  return promptPolicy((await getExtensionState('prompt-master', [], reader, true)).settings as Record<string, unknown>)
}
export async function studioState() {
  const [settings, lists, aiOn] = await Promise.all([policy(), activeLists('prompts'), isModuleEnabled('ai-assistant')])
  const aiAvailable = settings.aiEnabled && aiOn ? await publicAiReady('prompts') : false
  return { ...settings, aiAvailable, categories: lists.CATEGORY || [] }
}
export async function templateDirectory(input: Record<string, unknown>, admin = false, authorId: number | null = null) {
  const q = cleanText(input.q, 100), kind = isKind(input.kind) ? input.kind : '', category = cleanText(input.category, 40)
  const pageSize = admin ? 20 : 12
  const insensitive = /^postgres(?:ql)?:/.test(process.env.DATABASE_URL || '') ? { mode: 'insensitive' as const } : {}
  const desk = admin && input.desk === '1'
  const samples = input.samples === 'true', sort = input.sort === 'newest' ? 'newest' : 'curated'
  const author = Number(input.author), publicAuthor = Number.isSafeInteger(author) && author > 0 ? author : null
  const own = admin ? (authorId ? { createdById: authorId } : {}) : publicAuthor ? { createdById: publicAuthor } : {}
  const status = ['DRAFT', 'PENDING', 'PUBLISHED', 'TRASHED'].includes(String(input.status)) ? String(input.status) : { not: 'TRASHED' }
  const base: Prisma.PromptTemplateWhereInput = {
    ...own,
    ...(samples ? { showcase: { not: '{}' } } : desk && input.samples === 'false' ? { showcase: '{}' } : {}),
    ...(desk && (input.featured === 'yes' || input.featured === 'no') ? { featured: input.featured === 'yes' } : {}),
    ...(kind && { kind }), ...(category && { category }),
    ...(q && { OR: ['title', 'summary', 'tags', 'slug'].map(key => ({ [key]: { contains: desk ? q.replace(/[\\%_]/g, '\\$&') : q, ...insensitive } })) }),
  }
  if (desk) {
    return db.$transaction(async tx => {
      const groups = await tx.promptTemplate.groupBy({ by: ['status'], where: base, _count: { _all: true } })
      const counts = Object.fromEntries(groups.map(row => [row.status, row._count._all]))
      const total = typeof status === 'string' ? counts[status] || 0
        : groups.reduce((sum, group) => group.status === 'TRASHED' ? sum : sum + group._count._all, 0)
      const pages = Math.max(1, Math.ceil(total / pageSize))
      const page = Math.max(1, Math.min(pages, Math.floor(Number(input.page)) || 1))
      const orderBy: Prisma.PromptTemplateOrderByWithRelationInput[] = input.sort === 'updated'
        ? [{ updatedAt: 'desc' }, { id: 'desc' }]
        : sort === 'newest' ? [{ id: 'desc' }] : [{ featured: 'desc' }, { sortOrder: 'asc' }, { id: 'desc' }]
      const rows = await tx.promptTemplate.findMany({
        where: { ...base, status }, orderBy, skip: (page - 1) * pageSize, take: pageSize,
        include: { createdBy: { select: templateAuthor } },
      })
      return { templates: rows.map(row => ({ ...row, paywall: null })), total, page, pages, q, kind, category, sort, samples, author: '', counts }
    }, { isolationLevel: 'RepeatableRead' })
  }
  const where = admin ? { ...base, status } : { ...publicTemplateWhere(), ...await audienceClause('prompt'), ...base }
  const total = await db.promptTemplate.count({ where }), pages = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.max(1, Math.min(pages, Math.floor(Number(input.page) || 1)))
  const orderBy: Prisma.PromptTemplateOrderByWithRelationInput[] = sort === 'newest' ? [{ id: 'desc' }] : [{ featured: 'desc' }, { sortOrder: 'asc' }, { id: 'desc' }]
  const slice = { where, orderBy, skip: (page - 1) * pageSize, take: pageSize }
  const rows = admin ? await db.promptTemplate.findMany({ ...slice, include: { createdBy: { select: templateAuthor } } }) : await db.promptTemplate.findMany({ ...slice, select: publicTemplateSelect })
  const viewer = admin ? { userId: null, member: false } : await getViewer()
  const templates = admin ? rows.map(row => ({ ...row, paywall: null })) : await Promise.all(rows.map(row => publicSource(row, viewer)))
  const counts = admin ? await db.promptTemplate.groupBy({ by: ['status'], where: own, _count: { _all: true } }) : []
  return { templates, total, page, pages, q, kind, category, sort, samples, author: publicAuthor ? String(publicAuthor) : '', counts: Object.fromEntries(counts.map(row => [row.status, row._count._all])) }
}
export async function templateFacets(samples: boolean) {
  return db.promptTemplate.groupBy({ by: ['kind'], where: { ...publicTemplateWhere(), ...await audienceClause('prompt'), ...(samples ? { showcase: { not: '{}' } } : {}) }, _count: { _all: true } })
}
export async function templateBySlug(slug: string, reader: Prisma.TransactionClient = db, viewer?: { userId: number | null; member: boolean }) {
  const page = await templatePageBySlug(slug, reader, viewer)
  if (!page) return null
  const { publicAudience: _publicAudience, ...template } = page
  return template
}

export async function templatePageBySlug(slug: string, reader: Prisma.TransactionClient = db, viewer?: { userId: number | null; member: boolean }) {
  const row = await reader.promptTemplate.findFirst({ where: { slug, status: 'PUBLISHED', publishedAt: { lte: new Date() } }, select: { ...publicTemplateSelect, audienceGroups: true } })
  if (!row || !await opensAudience(row.audienceGroups, 'prompt')) return null
  const { audienceGroups, ...template } = row
  return { ...await publicSource(template, viewer || await getViewer()), publicAudience: audienceGroups === '' }
}

/** Never consult the editor's audience or entitlements when selecting a public example. */
export async function publicPromptPreview(slug: string, id: number) {
  if (!await isModuleEnabled('prompt-master')) return null
  const row = await db.promptTemplate.findFirst({
    where: { ...publicTemplateWhere(), slug, id }, select: publicTemplateSelect,
  })
  return row ? publicSource(row, { userId: null, member: false }) : null
}

export async function publicPromptSamples({ ids, exclude, query, limit }: {
  ids?: number[]; exclude?: number[]; query?: string; limit: number
}) {
  if (!await isModuleEnabled('prompt-master')) return []
  const search = { contains: containsLiteral(query?.trim() ?? ''), mode: 'insensitive' as const }
  return db.promptTemplate.findMany({
    where: {
      ...publicTemplateWhere(), id: { in: ids, notIn: exclude },
      ...(search.contains && { OR: [{ title: search }, { slug: search }] }),
    },
    select: { id: true, slug: true, title: true },
    orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }], take: limit,
  })
}
export async function templateForAdmin(id: number, authorId: number | null = null) {
  const template = await db.promptTemplate.findFirst({ where: { id, ...(authorId ? { createdById: authorId } : {}) }, include: { createdBy: { select: templateAuthor } } })
  if (!template) throw new PromptError('الگو پیدا نشد', 404)
  return template
}

/** Moderation only projects current waiting rows; commands remain with this owner. */
export async function waitingTemplates(status: 'PENDING' | 'TRASHED', take = 5) {
  const where = { status }, count = await db.promptTemplate.count({ where })
  const rows = await db.promptTemplate.findMany({ where, take, orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }], include: { createdBy: { select: { name: true } } } })
  return { count, items: rows.map(row => ({ id: row.id, text: row.title, full: row.summary, by: row.createdBy?.name || 'نویسنده', about: row.title, at: row.updatedAt })) }
}
export async function memberHistory(userId: number, input: Record<string, unknown> = {}) {
  const q = cleanText(input.q, 100), pinned = input.pinned === 'true'
  const where = { userId, ...(pinned ? { pinned: true } : {}), ...(q ? { title: { contains: q } } : {}) }
  const total = await db.promptGeneration.count({ where }), pages = Math.max(1, Math.ceil(total / 20))
  const page = Math.max(1, Math.min(pages, Math.floor(Number(input.page) || 1)))
  const items = await db.promptGeneration.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * 20, take: 20 })
  return { items, total, page, pages, q, pinned }
}
export async function memberGeneration(userId: number, id: number) {
  const item = await db.promptGeneration.findFirst({ where: { id, userId } })
  if (!item) throw new PromptError('خروجی پیدا نشد', 404)
  return item
}
