import type { Prisma } from '@prisma/client'
import { isModuleEnabled } from '@/extensions/server/modules'
import { db } from '@/platform/database/prisma'
import { containsLiteral } from '@/shared/text/search'
import { publicProductWhere } from '@/modules/catalog/domain/product-publication'
import { isStoreEnabled } from '@/modules/catalog/server/storefront'
import { livePostWhere } from '@/modules/journal/domain/journal'
import { postsWithRules } from '@/modules/membership/server/rules'
import { directlyPricedIds } from '@/modules/paywall/server/paywall'
import { categoryDescendants, type CategoryNode } from '../domain/categories'
import { targetScore, type ThemeTemplateMeta } from '../domain/theme-templates'
import { categoryMembership } from './categories'
import { closedSectionPlugins } from './maintenance'

type Sample = { id: number; slug: string; title: string }
type SingleType = 'single-post' | 'single-product'
type Kind = 'VIRTUAL' | 'PHYSICAL'
const limit = 16

/** Rule editing can target any public entry, independently of the current template's exclusions. */
export function singleRuleSamples(type: SingleType, { query, ids }: { query?: string; ids?: number[] }) {
  const prefix = type === 'single-post' ? 'post-id:' : 'product-id:'
  const targets = ids ? ids.slice(0, 200).map(id => prefix + id) : ['all']
  return singleSamples({
    type, generation: 1, conditions: targets.map(target => ({ mode: 'include', target })),
  }, { query })
}

/** Compile rule unions and vetoes before paging. Exact includes still obey every veto. */
async function sampleScope(meta: Pick<ThemeTemplateMeta, 'conditions'>, route: 'post' | 'product') {
  const wantsCategories = meta.conditions.some(rule => rule.target.startsWith(route + '-category:'))
  const select = { id: true, name: true, parentId: true }
  const nodes: CategoryNode[] = !wantsCategories ? [] : route === 'post'
    ? await db.postCategory.findMany({ select }) : await db.productCategory.findMany({ select })
  function targets(mode: 'include' | 'exclude') {
    const ids: number[] = [], kinds: Kind[] = []
    const categories = new Set<number>()
    let all = false
    for (const rule of meta.conditions) {
      if (rule.mode !== mode) continue
      if (targetScore(rule.target, { route })) all = true
      const [key, value] = rule.target.split(':')
      if (key === route + '-id') ids.push(Number(value))
      if (key === 'product-kind' && (value === 'VIRTUAL' || value === 'PHYSICAL')) kinds.push(value)
      if (key === route + '-category' && nodes.some(node => node.id === Number(value))) {
        for (const id of categoryDescendants(nodes, Number(value))) categories.add(id)
      }
    }
    return { all, ids, categories: [...categories], kinds }
  }
  return { include: targets('include'), exclude: targets('exclude') }
}

type Scope = Awaited<ReturnType<typeof sampleScope>>

// A nullable primary category must not hide an otherwise eligible uncategorized entry.
function outsideCategories(ids: number[]) {
  return { OR: [{ categoryId: null }, { categoryId: { notIn: ids } }] }
}

type Lookup = { query?: string; id?: number }

async function posts({ include, exclude }: Scope, { query, id }: Lookup) {
  const search = { contains: containsLiteral(query ?? ''), mode: 'insensitive' as const }
  const filters: Prisma.PostWhereInput[] = []
  if (id !== undefined) filters.push({ id })
  if (query) filters.push({ OR: [{ title: search }, { slug: search }] })
  const where: Prisma.PostWhereInput = {
    ...livePostWhere(), access: 'PUBLIC', AND: filters,
    ...(exclude.categories.length && {
      ...outsideCategories(exclude.categories),
      categories: { none: { categoryId: { in: exclude.categories } } },
    }),
  }
  const select = { id: true, title: true, slug: true }
  const [specific, recent] = await Promise.all([
    include.ids.length ? db.post.findMany({ select, where: {
      ...where, id: { in: include.ids, notIn: exclude.ids },
    } }) : [],
    include.all || include.categories.length ? db.post.findMany({
      select, where: {
        ...where, id: { notIn: [...exclude.ids, ...include.ids] },
        ...(!include.all && { AND: [...filters, categoryMembership(include.categories)] }),
      },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }], take: limit * 4,
    }) : [],
  ])
  // Bound the look-ahead and use the owning modules' batch access checks.
  const ids = [...specific, ...recent].map(row => row.id)
  const [paid, restricted] = await Promise.all([directlyPricedIds('post', ids), postsWithRules(ids)])
  return ordered(include.ids, specific, recent, row => !paid.has(row.id) && !restricted.has(row.id))
}

async function products({ include, exclude }: Scope, { query, id }: Lookup) {
  const search = { contains: containsLiteral(query ?? ''), mode: 'insensitive' as const }
  const filters: Prisma.ProductWhereInput[] = []
  if (id !== undefined) filters.push({ id })
  if (query) filters.push({ OR: [{ name: search }, { slug: search }] })
  const where: Prisma.ProductWhereInput = {
    ...publicProductWhere, access: 'PUBLIC', AND: filters,
    ...(exclude.kinds.length && { kind: { notIn: exclude.kinds } }),
    ...(exclude.categories.length && outsideCategories(exclude.categories)),
  }
  const select = { id: true, name: true, slug: true }
  const any: Prisma.ProductWhereInput[] = []
  if (include.categories.length) any.push({ categoryId: { in: include.categories } })
  if (include.kinds.length) any.push({ kind: { in: include.kinds } })
  const [specific, recent] = await Promise.all([
    include.ids.length ? db.product.findMany({ select, where: {
      ...where, id: { in: include.ids, notIn: exclude.ids },
    } }) : [],
    include.all || any.length ? db.product.findMany({
      select, where: {
        ...where, id: { notIn: [...exclude.ids, ...include.ids] },
        ...(!include.all && { AND: [...filters, { OR: any }] }),
      },
      orderBy: { id: 'desc' }, take: limit,
    }) : [],
  ])
  return ordered(include.ids, specific, recent).map(({ id, slug, name }) => ({ id, slug, title: name }))
}

function ordered<T extends { id: number }>(ids: number[], specific: T[], recent: T[], allowed = (_row: T) => true) {
  const byId = new Map(specific.filter(allowed).map(item => [item.id, item]))
  return [...ids.flatMap(id => byId.get(id) ?? []), ...recent.filter(allowed).slice(0, limit)]
}

export async function singleSamples(meta: Pick<ThemeTemplateMeta, 'type' | 'conditions' | 'generation'>, lookup: Lookup = {}): Promise<Sample[]> {
  const post = meta.type === 'single-post'
  if (post ? meta.generation !== 1 : meta.type !== 'single-product') return []
  const plugin = post ? 'journal' : 'store'
  if (!await isModuleEnabled(plugin) || (await closedSectionPlugins()).has(plugin)) return []
  if (!post && !await isStoreEnabled()) return []
  const scope = await sampleScope(meta, post ? 'post' : 'product')
  if (scope.exclude.all) return []
  return post ? posts(scope, lookup) : products(scope, lookup)
}
