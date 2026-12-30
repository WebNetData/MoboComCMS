import type { ItemRef } from '@/modules/content/domain/items'
import type { CurrentMedia } from '@/modules/media/domain/builder-relations'
import type { Prisma } from '@prisma/client'
import { containsLiteral } from '@/shared/text/search'
import type { BuilderWidget } from '@/modules/site/domain/builder'
import { feedEntryIds } from '@/modules/site/domain/builder-entries'
import { unrestrictedPostIds } from './builder-entry-access'
import { feedTagIds } from '@/modules/site/domain/builder-tags'
import { feedAuthorIds } from '@/modules/site/domain/builder-authors'
import { MAX_GRID_PAGE, appendsCards, gridWindow, gridGroups, multiFacet, type GridGroup, type GridRequest } from '@/modules/site/domain/builder-grid'
import { db } from '@/platform/database/prisma'
import { getSettings } from '@/modules/settings/server'
import { categoryDescendants } from '@/modules/site/domain/categories'
import { categoryMembership } from '@/modules/site/server/categories'
import type { LandingPost, LandingProduct } from '@/modules/site/domain/homepage'
import { livePostWhere } from '@/modules/journal/domain/journal'
import { publicProductWhere } from '@/modules/catalog/domain/product-publication'

/** Post query of a builder "posts" block. `categoryId` wins over `category` (slug). */
type FeedOptions = {
  choice?: { ids: number[]; mode: 'include' | 'exclude' | 'manual' }
  sort?: string; skip?: number; featured?: boolean; numbered?: boolean; append?: boolean
}
export type PostQuery = FeedOptions & {
  category: string; categoryId: number | null; limit: number; exclude: number | null; facetMode?: string
  linkedItems?: ItemRef[]
  tags?: { ids: number[]; mode: 'any' | 'all' | 'exclude' }
  byline?: { ids: number[]; exclude: boolean }
}
export type GridPost = LandingPost & { groups?: GridGroup[] }
export type ProductQuery = FeedOptions & { linkedIds?: number[]; category: string; categoryId: number | null; kind: '' | 'VIRTUAL' | 'PHYSICAL'; limit: number; exclude: number | null }

function feedKey(q: PostQuery | ProductQuery) {
  const choice = q.choice ? q.choice.mode + ':' + q.choice.ids.join(',') : ''
  return [q.categoryId ?? '', q.category, q.limit, q.exclude ?? '', q.sort || '', q.skip || 0, q.featured ? 1 : 0, choice]
}

export const postQueryKey = (q: PostQuery) => [
  'p', ...feedKey(q), q.facetMode || 'primary',
  q.byline ? (q.byline.exclude ? 'except:' : 'only:') + q.byline.ids.join(',') : '',
  q.tags ? q.tags.mode + ':' + q.tags.ids.join(',') : '',
  q.linkedItems?.map(item => item.type + ':' + item.id).join(',') ?? '*',
].join('|')
export const productQueryKey = (q: ProductQuery) => [
  's', ...feedKey(q), q.kind, q.linkedIds?.join(',') ?? '*',
].join('|')

function entryChoice({ entries, entryMode }: BuilderWidget['props']): FeedOptions['choice'] {
  if (!entries) return
  return { ids: feedEntryIds(entries), mode: entryMode === 'exclude' || entryMode === 'manual' ? entryMode : 'include' }
}

/** What the document is rendered for — lets "current section / category" blocks filter. */
export type BuilderContext = {
  currentMedia?: CurrentMedia
  postCategoryId?: number | null
  productCategoryId?: number | null
  currentPostId?: number | null
  /** Resolved by the Journal against enabled modules and public cards before rendering. */
  currentPostItems?: ItemRef[]
  currentPostTagIds?: number[]
  currentPostAuthorId?: number | null
  currentProductId?: number | null
}

const LIVE_SELECTOR = /^@(section|current)$/

export function postQueryOf(widget: BuilderWidget, context: BuilderContext): PostQuery {
  const raw = String(widget.props.category || '').trim()
  const current = LIVE_SELECTOR.test(raw)
  const { tags, tagMode, authors } = widget.props
  // The article owns up to 100 assignments plus a legacy primary tag.
  const tagIds = tags === '@current'
    ? [...new Set(context.currentPostTagIds)].sort((a, b) => a - b)
    : feedTagIds(tags || '')
  const selected = authors === '@current' ? String(context.currentPostAuthorId ?? '') : authors
  return {
    choice: entryChoice(widget.props),
    ...(widget.props.relationship === 'product' && { linkedItems: context.currentProductId
      ? [{ type: 'product' as const, id: context.currentProductId }] : [] }),
    ...(widget.props.relationship === 'shared' && { linkedItems: context.currentPostItems ?? [] }),
    ...(tags && { tags: { ids: tagIds, mode: tagMode === 'all' || tagMode === 'exclude' ? tagMode : 'any' } }),
    ...(authors && { byline: { ids: feedAuthorIds(selected), exclude: widget.props.authorMode === 'exclude' } }),
    sort: widget.props.sort, featured: widget.props.featured === 'only', skip: Number(widget.props.skip) || 0,
    category: current ? '' : raw.replace(/[^a-z0-9-]/gi, '').slice(0, 80),
    categoryId: current ? context.postCategoryId ?? null : null,
    numbered: widget.props.paginationStyle === 'numbers',
    append: appendsCards(widget.props.paginationStyle),
    facetMode: ['category', 'both'].includes(widget.props.filter) ? widget.props.facetMode : undefined,
    limit: Number(widget.props.limit) || 3,
    exclude: context.currentPostId ?? null,
  }
}

export function productQueryOf(widget: BuilderWidget, context: BuilderContext): ProductQuery {
  const raw = String(widget.props.category || '').trim()
  const current = LIVE_SELECTOR.test(raw)
  const kind = widget.props.kind === 'VIRTUAL' || widget.props.kind === 'PHYSICAL' ? widget.props.kind : ''
  return {
    sort: widget.props.sort, featured: widget.props.featured === 'only', skip: Number(widget.props.skip) || 0,
    category: current ? '' : raw.replace(/[^a-z0-9-]/gi, '').slice(0, 80),
    categoryId: current ? context.productCategoryId ?? null : null,
    numbered: widget.props.paginationStyle === 'numbers',
    append: appendsCards(widget.props.paginationStyle),
    choice: entryChoice(widget.props),
    ...(widget.props.relationship === 'article' && {
      linkedIds: (context.currentPostItems ?? []).filter(item => item.type === 'product').map(item => item.id),
    }),
    kind,
    limit: Number(widget.props.limit) || 3,
    exclude: context.currentProductId ?? null,
  }
}

const clampSkip = (n = 0) => Math.min(24, Math.max(0, Math.round(n) || 0))

export type FeedPage<T> = { rows: T[]; groups: GridGroup[]; more: boolean; pages?: number; failed?: boolean }
const empty = (failed = false) => ({ rows: [], groups: [], more: false, failed })
const groupFields = { id: true, name: true, nameEn: true }
const groupOrder = [{ name: 'asc' as const }, { id: 'asc' as const }]
const match = (term: string) => ({
  contains: containsLiteral(term),
  ...(/^postgres(?:ql)?:/.test(process.env.DATABASE_URL || '') ? { mode: 'insensitive' as const } : {}),
})

function windowOf(q: PostQuery | ProductQuery, grid?: GridRequest) {
  const { page, offset: start, capacity: size } = gridWindow(grid?.page ?? 1, q.limit, !!q.append && !q.numbered)
  const offset = clampSkip(q.skip)
  const skip = offset + start
  // Manual lists are bounded by the saved selection. Sort after eligibility,
  // search and facets, before applying any offset, page or load-more window.
  const manual = q.choice?.mode === 'manual' ? q.choice.ids : undefined
  const numbered = grid && q.numbered
  const countLimit = numbered && !manual ? offset + size * MAX_GRID_PAGE : 0
  const finish = <T extends { id: number }>(rows: T[], groups: GridGroup[], total?: number): FeedPage<T> => {
    if (manual) {
      const byId = new Map(rows.map(row => [row.id, row]))
      if (numbered) total = rows.length
      rows = manual.flatMap(id => byId.get(id) ?? []).slice(skip)
    }
    const result = { rows: rows.slice(0, size), groups }
    if (total === undefined) return { ...result, more: page < MAX_GRID_PAGE && rows.length > size }
    const pages = Math.min(MAX_GRID_PAGE, Math.ceil(Math.max(0, total - offset) / size))
    return { ...result, pages, more: page < pages }
  }
  return { skip: manual ? 0 : skip, take: manual ? manual.length : size + (grid && !countLimit ? 1 : 0), countLimit, finish }
}

export async function getBuilderPosts(q: PostQuery): Promise<GridPost[]> {
  return (await getPostPage(q)).rows
}

export async function getPostPage(q: PostQuery, grid?: GridRequest): Promise<FeedPage<GridPost>> {
  return postPage(q, grid).catch(() => empty(true))
}

async function postPage(q: PostQuery, grid?: GridRequest) {
  let where: Record<string, unknown> = livePostWhere()
  if (q.choice) {
    const { ids, mode } = q.choice
    if (!ids.length) return empty()
    const selected = mode === 'exclude' ? { id: { notIn: ids } }
      : { access: 'PUBLIC', id: { in: [...await unrestrictedPostIds(ids)] } }
    where = { AND: [where, selected] }
  }
  if (q.linkedItems) {
    if (!q.linkedItems.length) return empty()
    where = { ...where, itemLinks: { some: {
      OR: q.linkedItems.map(item => ({ itemType: item.type, itemId: item.id })),
    } } }
  }
  if (q.byline && !q.byline.ids.length) return empty()
  if (q.tags) {
    const { ids, mode } = q.tags
    if (!ids.length || ids.length > 101) return empty()
    // A deleted selection must not silently widen a saved exclusion or union.
    if (await db.postCategory.count({ where: { id: { in: ids } } }) !== ids.length) return empty()
    const conditions = mode === 'all' ? ids.map(id => categoryMembership([id]))
      : mode === 'exclude' ? [{
        OR: [{ categoryId: null }, { categoryId: { notIn: ids } }],
        categories: { none: { categoryId: { in: ids } } },
      }] : [categoryMembership(ids)]
    where = { AND: [where, ...conditions] }
  }
  if (q.categoryId || q.category) {
    const nodes = await db.postCategory.findMany({ select: { id: true, parentId: true, slug: true, name: true } })
    const selected = q.categoryId ? nodes.find((node) => node.id === q.categoryId) : nodes.find((node) => node.slug === q.category)
    if (!selected) return empty()
    where = { ...where, ...categoryMembership(categoryDescendants(nodes, selected.id)) }
  }
  if (q.exclude) where = { ...where, id: { not: q.exclude } }
  if (q.featured) where = { ...where, featured: true }
  if (q.byline) {
    const { exclude, ids } = q.byline
    // Keep uncredited stories when excluding named authors. SQL NOT IN alone drops NULL.
    const byline = exclude ? { OR: [{ authorId: null }, { authorId: { notIn: ids } }] } : { authorId: { in: ids } }
    where = { AND: [where, byline] }
  }
  const { skip, take, countLimit, finish } = windowOf(q, grid)
  const scope = where
  const multiple = multiFacet(q.facetMode)
  const assigned = multiple || q.facetMode === 'assigned'
  const localGroups = assigned && !grid
  const ids = multiple && grid?.groups ? gridGroups(grid.groups) : grid?.group ? [grid.group] : []
  if (ids.length) {
    const conditions = q.facetMode === 'all' ? ids.map(id => categoryMembership([id]))
      : [assigned ? categoryMembership(ids) : { categoryId: ids[0] }]
    where = { AND: [scope, ...conditions] }
  }
  if (grid?.term) {
    const search = match(grid.term)
    where = { AND: [where, { OR: [{ title: search }, { titleEn: search }] }] }
  }
  const args = {
    where, skip, take,
    orderBy: q.sort === 'popular' ? [{ views: 'desc' }, { id: 'desc' }]
      : q.sort === 'title' ? [{ title: 'asc' }, { id: 'asc' }]
      : q.sort === 'oldest' ? [{ publishedAt: 'asc' }, { id: 'asc' }] : [{ publishedAt: 'desc' }, { id: 'desc' }],
  } satisfies Prisma.PostFindManyArgs
  const fields = { id: true, slug: true, title: true, titleEn: true, excerpt: true, excerptEn: true, cover: true, publishedAt: true } as const
  if (localGroups) {
    const rows = await db.post.findMany({ ...args, select: {
      ...fields, category: { select: groupFields },
      categories: { select: { category: { select: groupFields } }, orderBy: { categoryId: 'asc' }, take: 100 },
    } })
    const entries = rows.map(({ categories, ...row }) => {
      const choices = new Map<number, GridGroup>()
      if (row.category) choices.set(row.category.id, row.category)
      for (const { category } of categories) choices.set(category.id, category)
      return { ...row, groups: Array.from(choices.values()) }
    })
    return finish(entries, [])
  }
  const [rows, groups, total] = await Promise.all([
    db.post.findMany({ ...args, select: { ...fields, category: { select: { name: true, nameEn: true } } } }),
    grid?.facets ? db.postCategory.findMany({
      where: assigned ? { OR: [{ posts: { some: scope } }, { assignments: { some: { post: scope } } }] }
        : { posts: { some: scope } }, select: groupFields, orderBy: groupOrder, take: 100,
    }) : [],
    countLimit ? db.post.count({ where, take: countLimit }) : undefined,
  ])
  return finish(rows, groups, total)
}

export async function getBuilderProducts(q: ProductQuery): Promise<LandingProduct[]> {
  return (await getProductPage(q)).rows
}

export async function getProductPage(q: ProductQuery, grid?: GridRequest): Promise<FeedPage<LandingProduct>> {
  return productPage(q, grid).catch(() => empty(true))
}

async function productPage(q: ProductQuery, grid?: GridRequest) {
  const settings = await getSettings()
  if (settings?.storeEnabled !== 'true') return empty()
  let where: Record<string, unknown> = publicProductWhere
  if (q.choice) {
    const { ids, mode } = q.choice
    if (!ids.length) return empty()
    const selected = mode === 'exclude' ? { id: { notIn: ids } } : { access: 'PUBLIC', id: { in: ids } }
    where = { AND: [where, selected] }
  }
  if (q.linkedIds) {
    if (!q.linkedIds.length) return empty()
    where = { AND: [where, { id: { in: q.linkedIds } }] }
  }
  if (q.kind) where = { ...where, kind: q.kind }
  if (q.categoryId || q.category) {
    const nodes = await db.productCategory.findMany({ select: { id: true, parentId: true, slug: true, name: true } })
    const selected = q.categoryId ? nodes.find((node) => node.id === q.categoryId) : nodes.find((node) => node.slug === q.category)
    if (!selected) return empty()
    where = { ...where, categoryId: { in: categoryDescendants(nodes, selected.id) } }
  }
  if (q.exclude) where = { ...where, id: { not: q.exclude } }
  if (q.featured) where = { ...where, featured: true }
  const { skip, take, countLimit, finish } = windowOf(q, grid)
  const scope = where
  if (grid?.group) where = { AND: [scope, { categoryId: grid.group }] }
  if (grid?.term) {
    const search = match(grid.term)
    where = { AND: [where, { OR: [{ name: search }, { nameEn: search }] }] }
  }
  const [rows, groups, total] = await Promise.all([
    db.product.findMany({
      where, skip, take,
      orderBy: q.sort === 'title' ? [{ name: 'asc' }, { id: 'asc' }] : q.sort === 'newest' ? [{ id: 'desc' }]
        : [{ featured: 'desc' }, { sortOrder: 'asc' }, { id: 'asc' }],
      select: { id: true, slug: true, name: true, nameEn: true, price: true, currency: true, image: true, category: { select: { name: true, nameEn: true } } },
    }),
    grid?.facets ? db.productCategory.findMany({
      where: { products: { some: scope } }, select: groupFields, orderBy: groupOrder, take: 100,
    }) : [],
    countLimit ? db.product.count({ where, take: countLimit }) : undefined,
  ])
  return finish(rows, groups, total)
}
