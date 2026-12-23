import type { Prisma } from '@prisma/client'
import type { NextRequest } from 'next/server'
import { isModuleEnabled } from '@/extensions/server/modules'
import { publicProductWhere } from '@/modules/catalog/domain/product-publication'
import { isStoreEnabled } from '@/modules/catalog/server/storefront'
import { requireUser } from '@/modules/identity/server/access'
import { marketplaceEnabled } from '@/modules/marketplace/server/marketplace'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'
import { getStoreSettings } from '@/modules/store/server/catalog'
import { destinationPauseNotice } from '@/modules/store/server/order-acceptance'
import { preorderIssue, readPurchaseInfo } from '@/modules/store/domain/purchase-info'
import { lineLimit } from '@/modules/store/domain/store'
import { db } from '@/platform/database/prisma'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { err, ok } from '@/platform/http/response'
import { SEED_WEIGHT } from '@/modules/recommendations/domain/provider'

const limit = 6
const sourceLimit = 12
const publicScope = { ...publicProductWhere, access: 'PUBLIC' } satisfies Prisma.ProductWhereInput
const affinity = {
  categoryId: true, brandId: true, kind: true,
  extraCategories: { select: { categoryId: true } },
} satisfies Prisma.ProductSelect
type Affinity = Prisma.ProductGetPayload<{ select: typeof affinity }>

function categories(product: Affinity) {
  return [...new Set([
    ...(product.categoryId ? [product.categoryId] : []),
    ...product.extraCategories.map(link => link.categoryId),
  ])]
}

async function permitted(userId: number) {
  if (!await isStoreEnabled()) return false
  const [member, pause, closed, settings] = await Promise.all([
    db.user.findUnique({
      where: { id: userId, status: 'ACTIVE', erasedAt: null },
      select: { recommendationStoreOptIn: true },
    }),
    db.setting.findUnique({ where: { key: 'personalRecommendationsEnabled' }, select: { value: true } }),
    closedSectionPlugins(),
    getStoreSettings(),
  ])
  return member?.recommendationStoreOptIn === true && pause?.value !== 'false' && !closed.has('store') && !settings.ordersPaused
}

export async function storeRecommendations(userId: number) {
  if (!await permitted(userId)) return []
  const now = new Date()
  const [favorites, views, marketplace] = await Promise.all([
    (await isModuleEnabled('reviews')) ? db.itemFavorite.findMany({
      where: { userId, itemType: 'product' }, orderBy: [{ createdAt: 'desc' }, { itemId: 'desc' }], take: sourceLimit,
      select: { itemId: true },
    }) : [],
    db.userRecentView.findMany({
      where: { userId, itemType: 'product', lastViewedAt: { gte: new Date(now.getTime() - 180 * 86_400_000) } },
      orderBy: [{ lastViewedAt: 'desc' }, { itemId: 'desc' }], take: sourceLimit, select: { itemId: true },
    }),
    marketplaceEnabled(),
  ])
  const signals = new Map(views.map(row => [row.itemId, SEED_WEIGHT.view]))
  for (const row of favorites) signals.set(row.itemId, SEED_WEIGHT.favorite)
  if (!signals.size) return []
  const sellers: Prisma.ProductWhereInput = marketplace
    ? { OR: [{ sellerId: null }, { seller: { is: { status: 'ACTIVE' } } }] }
    : { sellerId: null }
  const sources = await db.product.findMany({
    where: { AND: [publicScope, sellers, { id: { in: [...signals.keys()] } }] },
    select: { id: true, ...affinity },
  })
  const matches = sources.flatMap(source => {
    const groupIds = categories(source)
    return [
      ...(groupIds.length ? [{ kind: source.kind, categoryId: { in: groupIds } }, { kind: source.kind, extraCategories: { some: { categoryId: { in: groupIds } } } }] : []),
      ...(source.brandId ? [{ kind: source.kind, brandId: source.brandId }] : []),
    ]
  })
  if (!matches.length) return []
  const candidates = await db.product.findMany({
    where: { AND: [publicScope, sellers, {
      id: { notIn: [...signals.keys()] }, stock: { not: 0 },
      OR: matches,
    }] },
    orderBy: [{ soldCount: 'desc' }, { id: 'desc' }],
    take: 96,
    select: {
      ...affinity, id: true, slug: true, name: true, nameEn: true, stock: true, maxPerOrder: true,
      sellerId: true, digitalMode: true, onlineSalePauses: true, purchaseInfo: true,
      variants: { where: { active: true }, select: { id: true, stock: true } },
      files: { where: { active: true, recalledAt: null }, select: { id: true }, take: 1 },
    },
  })
  const eligible = candidates.flatMap(product => {
    const variants = product.variants.length ? product.variants : [{ id: null, stock: null }]
    const available = variants.some(variant => lineLimit(product.stock, variant.stock, product.maxPerOrder) > 0 &&
      !destinationPauseNotice(product, variant.id, now.getTime()))
    if (!available || (product.digitalMode === 'FILES' && !product.files.length) || preorderIssue(readPurchaseInfo(product.purchaseInfo).preorder, now)) return []
    const groupIds = categories(product)
    const score = Math.max(0, ...sources.map(source => {
      if (product.kind !== source.kind) return 0
      const sharedCategory = categories(source).some(id => groupIds.includes(id))
      const sharedBrand = source.brandId !== null && product.brandId === source.brandId
      return sharedCategory || sharedBrand ? (signals.get(source.id) ?? 0) + (sharedCategory ? 35 : 0) + (sharedBrand ? 12 : 0) : 0
    }))
    return score ? [{ product, score }] : []
  }).sort((left, right) => right.score - left.score)
  if (!eligible.length || !await permitted(userId) || marketplace && !await marketplaceEnabled()) return []
  return eligible.slice(0, limit).map(({ product }) => ({
    id: product.id, type: 'product', title: product.name, titleEn: product.nameEn, url: `/products/${encodeURIComponent(product.slug)}`,
  }))
}

export async function GET(request: NextRequest) {
  const member = await requireUser(request)
  let response: Response
  if (!member) response = err('وارد شوید', 401)
  else if (!(await rateLimitStrict(`recommendations:store:${member.id}`, 20, 60_000)).ok) response = err('کمی بعد دوباره تلاش کنید', 429)
  else {
    const items = await storeRecommendations(member.id)
    response = items.length && (await requireUser(request))?.id !== member.id
      ? err('وارد شوید', 401) : ok({ memberId: member.id, items })
  }
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}
