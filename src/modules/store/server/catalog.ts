import { publicProductWhere } from '@/modules/catalog/domain/product-publication'
import { sellableStock } from '@/modules/store/domain/store'
import { audienceClause } from '@/modules/account/server/item-audience'
import type { Prisma } from '@prisma/client'
import { deliversInstantly } from '@/modules/store/domain/digital-codes'
import { cache } from 'react'
import { RevisionError } from '@/modules/content/server/revisions'
import { db } from '@/platform/database/prisma'
import { readJsonSetting, createSectionSettingsHistory, type SectionSettingsContext } from '@/modules/settings/server'
import { richTextToPlain } from '@/shared/content/sanitize'
import { minorToNumber } from '@/shared/money'
import { unitPrice } from '@/modules/store/server/pricing'
import { publicProductOffer } from '@/modules/store/server/public-offer'
import { catalogSearchBatches } from '@/modules/store/server/catalog-search'
import { LISTING_SELECT, OFFER_VARIANTS, postgresListingBatches, type ListingRow } from '@/modules/store/server/catalog-listing-batches'
import { ListingPrices } from '@/modules/store/server/catalog-listing-prices'
import { simplePage } from '@/modules/store/server/catalog-simple-page'
import { listingFacets } from '@/modules/store/server/catalog-listing-facets'
import { normalizeDeviceModel } from '@/modules/catalog/domain/device-compatibility'
import { publicProductRelationshipIds } from '@/modules/catalog/server/product-relationships'
import { inCategories } from '@/modules/catalog/server/product-categories'
import {
  DEFAULT_STORE_SETTINGS, discountPercent, normalizeStoreSettings, type ShopQuery, type StoreSettings,
} from '@/modules/store/domain/store'

// Storefront reads: product cards, the shop landing rails, the filtered
// listing with facets and related products. Prices are the regular (non-VIP)
// prices; VIP pricing is applied on the product page, in the cart and at checkout.

const SETTINGS_KEY = 'store.merchandising.v1'

export async function getStoreSettings(): Promise<StoreSettings> {
  const stored = await readJsonSetting(SETTINGS_KEY)
  return normalizeStoreSettings(stored ?? {}, DEFAULT_STORE_SETTINGS)
}

const storefrontHistory = () => createSectionSettingsHistory(SETTINGS_KEY, 'settings-storefront', raw => normalizeStoreSettings(raw || {}, DEFAULT_STORE_SETTINGS), settings => ({ slides: settings.slides.length, banners: settings.banners.length }), { action: 'store.settings.update', targetId: 0 })
export const storefrontSettingsState = () => storefrontHistory().current()
export const restoreStorefrontSettings = (...args: Parameters<ReturnType<typeof storefrontHistory>['restore']>) => storefrontHistory().restore(...args)

export async function saveStoreSettings(input: unknown, context?: SectionSettingsContext) {
  if (input && typeof input === 'object' && 'ordinarySmsWindowSeconds' in input) {
    const seconds = input.ordinarySmsWindowSeconds
    if (typeof seconds !== 'number' || !Number.isSafeInteger(seconds) || seconds !== 0 && (seconds < 15 || seconds > 120)) throw new RevisionError('بازهٔ تجمیع پیامک باید صفر یا بین ۱۵ تا ۱۲۰ ثانیه باشد', 400)
  }
  const next = await storefrontHistory().save(input, context)
  return next
}

export type ProductCard = {
  id: number
  slug: string
  name: string
  image: string
  brand: string
  category: string
  kind: string
  /** A virtual product that hands over its code by itself on payment (and has one to give). */
  instant: boolean
  price: number
  listPrice: number
  discount: number
  currency: string
  inStock: boolean
  lowStock: number
  rating: number
  ratingCount: number
  soldCount: number
  views: number
  saleEndsAt: string | null
  hasVariants: boolean
  vipOnly: boolean
  createdAt: string
  excerpt: string
}

const CARD_INCLUDE = {
  brand: { select: { name: true, slug: true } },
  category: { select: { name: true, slug: true } },
  variants: OFFER_VARIANTS,
} satisfies Prisma.ProductInclude

type CardRow = Prisma.ProductGetPayload<{ include: typeof CARD_INCLUDE }>

async function ratings(ids: number[]) {
  if (!ids.length) return new Map<number, { rating: number; count: number }>()
  const rows = await db.productReview.groupBy({ by: ['productId'], where: { status: 'APPROVED', productId: { in: ids } }, _avg: { rating: true }, _count: { rating: true } }).catch(() => [])
  return new Map(rows.map((row) => [row.productId, { rating: Math.round((row._avg.rating || 0) * 10) / 10, count: row._count.rating }]))
}

function offerSummary(row: Parameters<typeof publicProductOffer>[0], ordersPaused: boolean, now: Date) {
  const offer = publicProductOffer(row, ordersPaused, now)
  const { currency, unitMinor, listMinor } = offer ?? unitPrice(row, null, false, now)
  return {
    variantId: offer?.variantId,
    price: minorToNumber(unitMinor, currency),
    listPrice: listMinor ? minorToNumber(listMinor, currency) : 0,
    discount: listMinor ? discountPercent(unitMinor, listMinor) : 0,
    currency,
    inStock: offer?.available ?? false,
    hasListPrice: !!listMinor,
  }
}

function toCard(row: CardRow, rating: { rating: number; count: number } | undefined, settings: StoreSettings, now: Date): ProductCard {
  const { variantId, price, listPrice, discount, currency, inStock, hasListPrice } = offerSummary(row, settings.ordersPaused, now)
  const stock = sellableStock(row.stock, row.variants.find(variant => variant.id === variantId)?.stock ?? -1)
  const threshold = row.lowStockAt || settings.lowStockDefault
  return {
    id: row.id, slug: row.slug, name: row.name, image: row.image, brand: row.brand?.name || '', category: row.category?.name || '', kind: row.kind, instant: deliversInstantly(row),
    price, listPrice, discount, currency,
    inStock, lowStock: inStock && stock >= 0 && stock <= threshold ? stock : 0,
    rating: rating?.rating || 0, ratingCount: rating?.count || 0, soldCount: row.soldCount, views: row.views,
    saleEndsAt: hasListPrice && row.saleEndsAt ? row.saleEndsAt.toISOString() : null,
    hasVariants: row.variants.length > 0, vipOnly: row.access === 'MEMBERS', createdAt: row.createdAt.toISOString(),
    excerpt: row.shortDescription || richTextToPlain(row.description, 140),
  }
}

async function cards(rows: CardRow[]) {
  const [rated, settings] = await Promise.all([ratings(rows.map((row) => row.id)), getStoreSettings()])
  const now = new Date()
  return rows.map((row) => toCard(row, rated.get(row.id), settings, now))
}

export async function productCards(where: Prisma.ProductWhereInput, orderBy: Prisma.ProductOrderByWithRelationInput[] = [{ id: 'desc' }], take = 12) {
  const rows = await db.product.findMany({ where: { AND: [{ active: true, approval: 'APPROVED', audienceGroups: '' }, where] }, orderBy, take, include: CARD_INCLUDE }).catch(() => [] as CardRow[])
  return cards(rows)
}

/** Dashboard service discovery uses the same cards/pricing and canonical audience rules. */
export async function memberServiceCards(query = '', foreign = false, page = 1) {
  const q = query.trim().slice(0, 80), current = Number.isSafeInteger(page) ? Math.max(1, Math.min(1000, page)) : 1
  const where: Prisma.ProductWhereInput = { active: true, approval: 'APPROVED', kind: 'VIRTUAL', digitalMode: { not: 'FILES' }, ...(foreign ? { openAmount: true } : {}), ...(await audienceClause('product')), ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { shortDescription: { contains: q, mode: 'insensitive' } }] } : {}) }
  const [rows, total] = await Promise.all([db.product.findMany({ where, orderBy: [{ sortOrder: 'asc' }, { id: 'desc' }], skip: (current - 1) * 12, take: 12, include: CARD_INCLUDE }), db.product.count({ where })])
  return { items: await cards(rows), total, page: current, pages: Math.max(1, Math.ceil(total / 12)) }
}

// ------------------------------------------------------------------ categories

export type CategoryNode = { id: number; slug: string; name: string; image: string; icon: string; description: string; parentId: number | null; kind: string; count: number; total: number; children: CategoryNode[] }

/** Which products each category holds, as main or further category (sets, so a product counts once per branch). */
async function membership(where: Prisma.ProductWhereInput) {
  const [own, extra] = await Promise.all([
    db.product.findMany({ where: { ...where, categoryId: { not: null } }, select: { id: true, categoryId: true } }).catch(() => []),
    db.productCategoryAssignment.findMany({ where: { product: where }, select: { productId: true, categoryId: true } }).catch(() => []),
  ])
  const map = new Map<number, Set<number>>()
  const add = (categoryId: number, productId: number) => { let set = map.get(categoryId); if (!set) map.set(categoryId, set = new Set()); set.add(productId) }
  for (const row of own) add(row.categoryId!, row.id)
  for (const row of extra) add(row.categoryId, row.productId)
  return map
}

/** The distinct products of a category and everything under it (a loop in the tree is cut). */
function branchSets(members: Map<number, Set<number>>) {
  const memo = new Map<number, Set<number>>()
  const of = (node: { id: number; children: { id: number; children: unknown[] }[] }, path: Set<number> = new Set()): Set<number> => {
    const known = memo.get(node.id)
    if (known) return known
    if (path.has(node.id)) return new Set()
    path.add(node.id)
    const all = new Set(members.get(node.id) || [])
    for (const child of node.children as { id: number; children: { id: number; children: unknown[] }[] }[]) for (const id of of(child, path)) all.add(id)
    path.delete(node.id)
    memo.set(node.id, all)
    return all
  }
  return of
}

/** Collapse duplicate assignments in PostgreSQL before returning branch totals to the UI. */
async function publicCategoryCounts() {
  const rows = await db.$queryRaw<{ id: number; direct: number; total: number }[]>`
    WITH RECURSIVE visible AS (
      SELECT id, "categoryId" FROM "Product" WHERE active AND approval = 'APPROVED' AND "audienceGroups" = ''
    ), assigned AS (
      SELECT id AS product, "categoryId" AS category FROM visible WHERE "categoryId" IS NOT NULL
      UNION
      SELECT v.id, a."categoryId" FROM visible v JOIN "ProductCategoryAssignment" a ON a."productId" = v.id
    ), branches(product, category) AS (
      SELECT product, category FROM assigned
      UNION
      SELECT b.product, c."parentId" FROM branches b JOIN "ProductCategory" c ON c.id = b.category
      WHERE c."parentId" IS NOT NULL
    )
    SELECT b.category AS id, count(a.product)::int AS direct, count(*)::int AS total
    FROM branches b LEFT JOIN assigned a ON a.product = b.product AND a.category = b.category
    GROUP BY b.category
  `
  return new Map(rows.map(row => [row.id, row]))
}

/** Whole product-category tree with direct and subtree product counts (active products). */
export const categoryTree = cache(async (): Promise<CategoryNode[]> => {
  const postgres = process.env.DATABASE_URL?.startsWith('postgres')
  const [rows, members, counts] = await Promise.all([
    db.productCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    postgres ? new Map<number, Set<number>>() : membership(publicProductWhere),
    postgres ? publicCategoryCounts() : null,
  ])
  const direct = new Map([...members].map(([id, set]) => [id, set.size]))
  const nodes = new Map<number, CategoryNode>(rows.map((row) => [row.id, { id: row.id, slug: row.slug, name: row.name, image: row.image, icon: row.icon, description: row.description, parentId: row.parentId, kind: row.kind, count: counts?.get(row.id)?.direct ?? direct.get(row.id) ?? 0, total: counts?.get(row.id)?.total ?? 0, children: [] }]))
  const roots: CategoryNode[] = []
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : null
    if (parent && parent !== node) parent.children.push(node)
    else roots.push(node)
  }
  if (counts) return roots
  const setOf = branchSets(members)
  const fill = (node: CategoryNode, depth = 0) => { node.total = setOf(node).size; if (depth < 20) node.children.forEach((child) => fill(child, depth + 1)) }
  roots.forEach((root) => fill(root))
  return roots
})

export function findCategory(tree: CategoryNode[], slug: string): { node: CategoryNode; chain: CategoryNode[] } | null {
  const walk = (nodes: CategoryNode[], chain: CategoryNode[]): { node: CategoryNode; chain: CategoryNode[] } | null => {
    for (const node of nodes) {
      if (node.slug === slug) return { node, chain: [...chain, node] }
      const found = walk(node.children, [...chain, node])
      if (found) return found
    }
    return null
  }
  return walk(tree, [])
}

const subtreeIds = (node: CategoryNode): number[] => [node.id, ...node.children.flatMap(subtreeIds)]

// ------------------------------------------------------------------ landing

export async function shopHome() {
  const settings = await getStoreSettings()
  const now = new Date()
  const [tree, offersRaw, bestselling, newest, popular, brands] = await Promise.all([
    categoryTree(),
    productCards({ compareAtMinor: { gt: 0 }, OR: [{ saleEndsAt: null }, { saleEndsAt: { gt: now } }] }, [{ saleEndsAt: 'asc' }, { soldCount: 'desc' }], 24),
    productCards({}, [{ soldCount: 'desc' }, { id: 'desc' }], 12),
    productCards({}, [{ createdAt: 'desc' }], 12),
    productCards({}, [{ views: 'desc' }, { id: 'desc' }], 12),
    settings.showBrands ? db.productBrand.findMany({ where: { products: { some: { active: true, approval: 'APPROVED', audienceGroups: '' } } }, orderBy: [{ featured: 'desc' }, { sortOrder: 'asc' }, { name: 'asc' }], take: 18, select: { id: true, slug: true, name: true, logo: true } }) : Promise.resolve([]),
  ])
  const offers = offersRaw.filter((card) => card.discount > 0).slice(0, 12)
  // One rail per top-level category that has enough products (up to three).
  const rails = await Promise.all(tree.filter((node) => node.total >= 4).slice(0, 3).map(async (node) => ({
    category: { slug: node.slug, name: node.name },
    products: await productCards(inCategories(subtreeIds(node)), [{ featured: 'desc' }, { soldCount: 'desc' }, { id: 'desc' }], 12),
  })))
  return { settings, categories: tree, offers, bestselling, newest, popular, brands, rails }
}

// ------------------------------------------------------------------ the two halves of the shop

export type DivisionCategory = { slug: string; name: string; image: string; icon: string; total: number; children: { slug: string; name: string; total: number }[] }
export type ShopDivision = { kind: 'PHYSICAL' | 'VIRTUAL'; total: number; categories: DivisionCategory[]; products: ProductCard[] }

/**
 * The shop as its two halves — goods that are shipped and products that are delivered online. Each half
 * carries the categories (with their sub-categories) that hold products of its kind, counted for that kind only.
 */
export async function shopDivisions(): Promise<ShopDivision[]> {
  const tree = await categoryTree()
  return Promise.all((['PHYSICAL', 'VIRTUAL'] as const).map(async (kind) => {
    const where = { active: true, approval: 'APPROVED', audienceGroups: '', kind }
    const [members, total, products] = await Promise.all([
      membership(where),
      db.product.count({ where }).catch(() => 0),
      productCards({ kind }, [{ featured: 'desc' }, { soldCount: 'desc' }, { id: 'desc' }], 12),
    ])
    // Counted for this kind only; a product ticked under a parent and its child counts once.
    const setOf = branchSets(members)
    const categories = tree.map((node) => {
      const children = node.children.map((child) => ({ slug: child.slug, name: child.name, total: setOf(child).size })).filter((child) => child.total > 0)
      return { slug: node.slug, name: node.name, image: node.image, icon: node.icon, total: setOf(node).size, children }
    }).filter((node, index) => node.total > 0 && (tree[index].kind === '' || tree[index].kind === kind)).sort((a, b) => b.total - a.total)
    return { kind, total, categories, products }
  }))
}

// ------------------------------------------------------------------ listing

const LISTING_BATCH_SIZE = 500
type PriceEntry = { id: number; inStock: boolean; discount: number; currency: string; rank: number }
const rankValue: Record<ShopQuery['sort'], (row: ListingRow, price: number) => number> = {
  newest: row => -row.createdAt.getTime(),
  bestselling: row => -row.soldCount,
  views: row => -row.views,
  cheap: (_, price) => price,
  expensive: (_, price) => -price,
  discount: (_, price) => price,
}

async function* listingBatches(
  scope: Prisma.ProductWhereInput, brand: Prisma.ProductWhereInput, query: ShopQuery,
  audience: string[], categoryIds?: number[],
) {
  const productRows = (where: Prisma.ProductWhereInput) => db.product.findMany({
    where: { AND: [where, brand] }, select: LISTING_SELECT, orderBy: { id: 'desc' }, take: LISTING_BATCH_SIZE,
  })
  // Count each option against the other filters but without the selected brand.
  const brandsFor = (where: Prisma.ProductWhereInput) => db.product.groupBy({
    by: ['brandId'], where: { AND: [where, { brandId: { not: null } }] }, _count: { _all: true },
  })
  if (query.q) {
    for await (const ids of catalogSearchBatches(query.q, {
      audience, kind: query.files ? 'VIRTUAL' : query.kind || undefined, categoryIds, files: query.files === true,
    }, LISTING_BATCH_SIZE)) {
      const where = { AND: [scope, { id: { in: ids } }] }
      const [rows, brands] = await Promise.all([productRows(where), brandsFor(where)])
      yield { rows, brands, rated: await ratings(rows.map(row => row.id)) }
    }
    return
  }

  let before: number | undefined
  for (;;) {
    const where = before === undefined ? scope : { AND: [scope, { id: { lt: before } }] }
    const [rows, brands] = await Promise.all([productRows(where), before === undefined ? brandsFor(scope) : []])
    yield { rows, brands, rated: await ratings(rows.map(row => row.id)) }
    if (rows.length < LISTING_BATCH_SIZE) return
    before = rows[rows.length - 1].id
  }
}

export async function shopListing(query: ShopQuery, pageSize = 24) {
  const now = new Date()
  const [tree, audience, settings] = await Promise.all([
    categoryTree(), audienceClause('product'), getStoreSettings(),
  ])
  const found = query.category ? findCategory(tree, query.category) : null
  const scope: Prisma.ProductWhereInput = { active: true, approval: 'APPROVED', ...audience }
  const categoryIds = found ? subtreeIds(found.node) : undefined
  // A product can belong to the branch through its primary category or a further category.
  if (categoryIds) scope.AND = [inCategories(categoryIds)]
  if (query.kind) scope.kind = query.kind
  if (query.files) {
    scope.kind = 'VIRTUAL'
    scope.digitalMode = 'FILES'
    scope.files = { some: { active: true } }
  }
  const model = query.model ? normalizeDeviceModel(query.model) : undefined
  if (model !== undefined) scope.deviceCompatibility = { some: { normalizedModel: model, status: 'COMPATIBLE' } }
  const audiences = typeof audience.audienceGroups === 'string' ? [audience.audienceGroups] : audience.audienceGroups.in
  const brand = query.brands.length ? { brand: { slug: { in: query.brands } } } : {}
  // Extra audience constraints need Prisma's full predicate to remain authoritative.
  const sqlScope = process.env.DATABASE_URL?.startsWith('postgres') && Object.keys(audience).every(key => key === 'audienceGroups')
    ? { audience: audiences, categoryIds, kind: query.files ? 'VIRTUAL' : query.kind || undefined, files: query.files === true, model }
    : null

  async function pageCards(visibleIds: number[], brandCounts: Map<number, number>) {
    const [productRows, rated, brandRows] = await Promise.all([
      visibleIds.length ? db.product.findMany({
        where: { AND: [scope, brand, { id: { in: visibleIds } }] }, include: CARD_INCLUDE,
      }) : [],
      ratings(visibleIds),
      brandCounts.size ? db.productBrand.findMany({
        where: { id: { in: [...brandCounts.keys()] } }, select: { id: true, slug: true, name: true, logo: true },
      }) : [],
    ])
    const byId = new Map(productRows.map(row => [row.id, row]))
    return {
      products: visibleIds.flatMap(id => {
        const row = byId.get(id)
        return row ? [toCard(row, rated.get(id), settings, now)] : []
      }),
      brands: brandRows.map(row => ({ ...row, count: brandCounts.get(row.id) ?? 0 }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fa')),
    }
  }

  const direct = sqlScope ? await simplePage(query, sqlScope, pageSize, settings.ordersPaused, row => offerSummary(row, false, now)) : null
  if (direct) {
    const { visibleIds, brandCounts, quartiles, ...summary } = direct
    return {
      tree, category: found, ...summary, ...await pageCards(visibleIds, brandCounts),
      capped: false, priceSteps: bucketEdges(quartiles), specFacets: [], currency: 'IRT',
    }
  }

  const facets = await listingFacets(query, now)
  const list: PriceEntry[] = []
  const keep = query.page * pageSize
  let total = 0
  const compare = (a: PriceEntry, b: PriceEntry) => Number(b.inStock) - Number(a.inStock)
    || (query.sort === 'discount' ? b.discount - a.discount : 0)
    || a.rank - b.rank || b.id - a.id
  const brandCounts = new Map<number, number>()
  let min = Infinity, max = -Infinity
  let fallbackCurrency: string | undefined
  let priceCurrency: string | undefined
  let mixedCurrency = false
  const prices = new ListingPrices()
  let priceCount = 0
  let priceMin = Infinity, priceMax = -Infinity
  const batches = sqlScope
    ? postgresListingBatches(sqlScope, query.q, query.brands, LISTING_BATCH_SIZE)
    : listingBatches(scope, brand, query, audiences, categoryIds)
  for await (const { rows, brands, rated } of batches) {
    for (const { brandId, _count } of brands) {
      if (brandId !== null) brandCounts.set(brandId, (brandCounts.get(brandId) ?? 0) + _count._all)
    }
    fallbackCurrency ??= rows[0]?.currency
    for (const row of rows) {
      const { inStock, price, discount, currency } = offerSummary(row, settings.ordersPaused, now)
      const { matches, matchesWithoutPrice } = facets.observe(row, {
        inStock, price, discount, instant: deliversInstantly(row), rating: rated.get(row.id)?.rating ?? 0,
      })
      min = Math.min(min, price)
      max = Math.max(max, price)
      if (matches) {
        total++
        list.push({ id: row.id, inStock, discount, currency, rank: rankValue[query.sort](row, price) })
      }
      // A shared numeric range is meaningful only in one unit.
      if (matchesWithoutPrice && !mixedCurrency) {
        priceCurrency ??= currency
        mixedCurrency = priceCurrency !== currency
        if (mixedCurrency) prices.clear()
        else {
          priceCount++
          prices.add(price)
          priceMin = Math.min(priceMin, price)
          priceMax = Math.max(priceMax, price)
        }
      }
    }
    // Later batches cannot promote a row already behind the requested page.
    if (list.length >= keep + Math.max(keep, LISTING_BATCH_SIZE)) {
      list.sort(compare)
      list.length = keep
    }
  }

  list.sort(compare)
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(query.page, pages)
  const visibleIds = list.slice((page - 1) * pageSize, page * pageSize).map(item => item.id)
  return {
    tree, category: found, ...await pageCards(visibleIds, brandCounts),
    total, page, pages, capped: false,
    priceBounds: fallbackCurrency === undefined ? { min: 0, max: 0 } : { min, max },
    priceSteps: bucketEdges(prices.quartiles()),
    priceRange: !mixedCurrency && priceCount > 1 ? { min: Math.floor(priceMin), max: Math.ceil(priceMax) } : null,
    priceCurrency: !mixedCurrency ? priceCurrency ?? null : null,
    ...facets.result(),
    currency: list[0]?.currency || fallbackCurrency || 'IRT',
  }
}

/** Four price ranges with round edges from the listed prices (none for a handful of products). */
export function priceBuckets(prices: number[]): { min: number; max: number }[] {
  const distribution = new ListingPrices()
  for (const price of prices) distribution.add(price)
  return bucketEdges(distribution.quartiles())
}

function bucketEdges(quartiles: number[]) {
  const round = (value: number) => { const step = 10 ** Math.max(0, Math.floor(Math.log10(value)) - 1); return Math.max(step, Math.round(value / step) * step) }
  const edges = [...new Set(quartiles.map(round))].sort((a, b) => a - b)
  if (!edges.length) return []
  return [{ min: 0, max: edges[0] }, ...edges.slice(1).map((edge, index) => ({ min: edges[index], max: edge })), { min: edges[edges.length - 1], max: 0 }]
}

// ------------------------------------------------------------------ one half of the shop

/** Front page data of one half of the shop (digital or physical): its own offers, best sellers, categories and brands. */
export async function shopDivisionHome(kind: 'PHYSICAL' | 'VIRTUAL') {
  const settings = await getStoreSettings()
  const now = new Date()
  const [divisions, tree, offersRaw, bestselling, newest, popular, brands] = await Promise.all([
    shopDivisions(),
    categoryTree(),
    productCards({ kind, compareAtMinor: { gt: 0 }, OR: [{ saleEndsAt: null }, { saleEndsAt: { gt: now } }] }, [{ saleEndsAt: 'asc' }, { soldCount: 'desc' }], 24),
    productCards({ kind }, [{ soldCount: 'desc' }, { id: 'desc' }], 12),
    productCards({ kind }, [{ createdAt: 'desc' }], 12),
    productCards({ kind }, [{ views: 'desc' }, { id: 'desc' }], 12),
    settings.showBrands ? db.productBrand.findMany({ where: { products: { some: { active: true, approval: 'APPROVED', audienceGroups: '', kind } } }, orderBy: [{ featured: 'desc' }, { sortOrder: 'asc' }, { name: 'asc' }], take: 18, select: { id: true, slug: true, name: true, logo: true } }).catch(() => []) : [],
  ])
  const division = divisions.find((item) => item.kind === kind) || { kind, total: 0, categories: [], products: [] }
  const nodes = new Map<string, CategoryNode>()
  const walk = (list: CategoryNode[]) => { for (const node of list) { nodes.set(node.slug, node); walk(node.children) } }
  walk(tree)
  // One rail per category of this half that has enough of its products (up to four).
  const rails = (await Promise.all(division.categories.slice(0, 4).map(async (category) => {
    const node = nodes.get(category.slug)
    const products = node ? await productCards({ kind, ...inCategories(subtreeIds(node)) }, [{ featured: 'desc' }, { soldCount: 'desc' }, { id: 'desc' }], 12) : []
    return { category: { slug: category.slug, name: category.name }, products }
  }))).filter((rail) => rail.products.length >= 3)
  return { settings, division, offers: offersRaw.filter((card) => card.discount > 0).slice(0, 12), bestselling, newest, popular, brands, rails }
}

// ------------------------------------------------------------------ product page

export async function relatedProducts(product: { id: number; categoryId: number | null; brandId: number | null }, take = 12) {
  const ids = (await getStoreSettings()).showProductRelationships ? await publicProductRelationshipIds(product.id, 'RELATED', take) : []
  const explicit = ids.length ? await productCards({ id: { in: ids } }, [{ id: 'asc' }], take) : []
  const cardsById = new Map(explicit.map(card => [card.id, card]))
  const ordered = ids.flatMap(id => cardsById.has(id) ? [cardsById.get(id)!] : [])
  if (ordered.length >= take) return ordered.slice(0, take)
  const same = await productCards({ id: { notIn: [product.id, ...ordered.map(card => card.id)] }, ...(product.categoryId ? { categoryId: product.categoryId } : product.brandId ? { brandId: product.brandId } : {}) }, [{ soldCount: 'desc' }, { id: 'desc' }], take - ordered.length)
  if (ordered.length + same.length >= 4 || !product.categoryId) return [...ordered, ...same]
  const more = await productCards({ id: { notIn: [product.id, ...ordered.map(card => card.id), ...same.map(card => card.id)] } }, [{ soldCount: 'desc' }], take - ordered.length - same.length)
  return [...ordered, ...same, ...more]
}

/** Best-effort view counter (never blocks the page). */
export function countProductView(id: number) {
  void db.product.update({ where: { id }, data: { views: { increment: 1 } } }).catch(() => {})
}

export async function brandBySlug(slug: string) {
  return db.productBrand.findUnique({ where: { slug } })
}

// ------------------------------------------------------------------ file store

/** What a file product's card shows about its files: never a download address, only their kinds, count and size. */
export type FileCard = ProductCard & { files: { count: number; bytes: number; types: string[] } }
const FILE_WHERE = { kind: 'VIRTUAL', digitalMode: 'FILES', files: { some: { active: true } } } satisfies Prisma.ProductWhereInput
const fileType = (name: string) => { const ext = name.split('.').pop()?.toUpperCase() || ''; return /^[A-Z0-9]{2,5}$/.test(ext) && ext !== name.toUpperCase() ? ext : 'FILE' }

async function fileCards(where: Prisma.ProductWhereInput, orderBy: Prisma.ProductOrderByWithRelationInput[], take: number): Promise<FileCard[]> {
  const list = await productCards({ AND: [FILE_WHERE, where] }, orderBy, take)
  if (!list.length) return []
  const rows = await db.productFile.findMany({ where: { productId: { in: list.map((card) => card.id) }, active: true }, select: { productId: true, filename: true, sizeBytes: true } }).catch(() => [])
  const by = new Map<number, { count: number; bytes: number; types: string[] }>()
  for (const row of rows) {
    const entry = by.get(row.productId) || { count: 0, bytes: 0, types: [] }
    entry.count += 1; entry.bytes += Number(row.sizeBytes)
    const type = fileType(row.filename); if (!entry.types.includes(type)) entry.types.push(type)
    by.set(row.productId, entry)
  }
  return list.map((card) => ({ ...card, files: by.get(card.id) || { count: 0, bytes: 0, types: [] } }))
}

/** The file store's own front: its numbers, categories, a spotlight, and new, best-selling and free files. */
export async function fileStoreHome() {
  const settings = await getStoreSettings()
  const [newest, bestselling, popular, total, totals, categories] = await Promise.all([
    fileCards({}, [{ createdAt: 'desc' }], 12),
    fileCards({}, [{ soldCount: 'desc' }, { id: 'desc' }], 8),
    fileCards({}, [{ views: 'desc' }, { id: 'desc' }], 8),
    db.product.count({ where: { AND: [publicProductWhere, FILE_WHERE] } }).catch(() => 0),
    db.productFile.aggregate({ where: { active: true, product: { AND: [publicProductWhere, FILE_WHERE] } }, _count: { _all: true }, _sum: { sizeBytes: true } }).catch(() => null),
    db.productCategory.findMany({ where: { products: { some: { AND: [publicProductWhere, FILE_WHERE] } } }, select: { slug: true, name: true, image: true, _count: { select: { products: { where: { AND: [publicProductWhere, FILE_WHERE] } } } } }, orderBy: { sortOrder: 'asc' }, take: 12 }).catch(() => []),
  ])
  const sold = bestselling.reduce((sum, card) => sum + card.soldCount, 0)
  const spotlight = bestselling.find((card) => card.soldCount > 0 && card.image) || newest.find((card) => card.image) || newest[0] || null
  return {
    settings, newest, bestselling: bestselling.filter((card) => card.soldCount > 0), popular: popular.filter((card) => card.views > 0), spotlight,
    stats: { products: total, files: totals?._count._all || 0, bytes: Number(totals?._sum.sizeBytes || 0), sold },
    categories: categories.map((row) => ({ slug: row.slug, name: row.name, image: row.image, total: row._count.products })).filter((row) => row.total > 0),
  }
}
