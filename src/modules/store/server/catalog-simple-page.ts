import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import type { ShopQuery } from '@/modules/store/domain/store'

type Where = Prisma.ProductWhereInput
const order: Record<ShopQuery['sort'], Prisma.ProductOrderByWithRelationInput> = {
  cheap: { priceMinor: 'asc' }, expensive: { priceMinor: 'desc' }, discount: { priceMinor: 'asc' },
  newest: { createdAt: 'desc' }, bestselling: { soldCount: 'desc' }, views: { views: 'desc' },
}

// Only use direct SQL pagination when the stored amount and stock are the public offer.
// Any variant, rating, specification, legacy price or special sale rule uses the full evaluator.
const complex: Where = { OR: [
  { variants: { some: {} } }, { reviews: { some: { status: 'APPROVED' } } },
  { specifications: { not: '{}' } }, { purchaseInfo: { not: '{}' } }, { onlineSalePauses: { not: '[]' } },
  { compareAtMinor: { not: 0n } }, { priceMinor: { lte: 0n } }, { priceMinor: { gt: BigInt(Number.MAX_SAFE_INTEGER) } },
  { currency: { not: 'IRT' } },
] }

export async function simplePage(query: ShopQuery, scope: Where, brand: Where, size: number, paused: boolean) {
  if (!process.env.DATABASE_URL?.startsWith('postgres') || query.q || query.rating || query.discounted || query.instant || Object.keys(query.specs).length || paused) return null
  const base = { AND: [scope, brand] }
  const inStock: Where = { stock: { not: 0 } }
  const price: Where = { priceMinor: {
    ...(query.min ? { gte: BigInt(Math.ceil(query.min)) } : {}),
    ...(query.max ? { lte: BigInt(Math.floor(query.max)) } : {}),
  } }
  // Eligibility, totals and ordered IDs must refer to the same snapshot.
  return db.$transaction(async tx => {
    const exceptional = await tx.product.findFirst({ where: { AND: [base, complex] }, select: { id: true } })
    if (exceptional) return null
    const bounds = await tx.product.aggregate({ where: base, _min: { priceMinor: true }, _max: { priceMinor: true }, _count: true })
    if (bounds._count < 500) return null
    const available = await tx.product.count({ where: { AND: [base, price, inStock] } })
    const priced = query.available ? { AND: [base, inStock] } : base
    const range = query.available
      ? await tx.product.aggregate({ where: priced, _min: { priceMinor: true }, _max: { priceMinor: true }, _count: true })
      : bounds
    const total = query.available ? available : query.min || query.max
      ? await tx.product.count({ where: { AND: [base, price] } }) : bounds._count
    const instant = await tx.product.count({ where: {
      AND: [base, price], kind: 'VIRTUAL', digitalMode: 'CODES', stock: { gt: 0 },
    } })
    const brandRows = await tx.product.groupBy({
      by: ['brandId'], where: { AND: [scope, { brandId: { not: null } }] }, _count: { _all: true },
    })
    const pages = Math.max(1, Math.ceil(total / size))
    const page = Math.min(query.page, pages)
    const start = (page - 1) * size
    const ids = (stock: Where, skip: number, take: number) => tx.product.findMany({
      where: { AND: [base, price, stock] }, orderBy: [order[query.sort], { id: 'desc' }], skip, take, select: { id: true },
    })
    const rows = start < available ? await ids(inStock, start, size) : []
    if (!query.available && rows.length < size && total > available) {
      rows.push(...await ids({ stock: 0 }, Math.max(0, start - available), size - rows.length))
    }
    const quartiles: number[] = []
    if (range._count >= 6) {
      for (const fraction of [0.25, 0.5, 0.75]) {
        const row = await tx.product.findFirstOrThrow({
          where: priced, orderBy: { priceMinor: 'asc' }, skip: Math.floor(fraction * (range._count - 1)), select: { priceMinor: true },
        })
        quartiles.push(Number(row.priceMinor))
      }
    }
    return {
      total, page, pages, visibleIds: rows.map(row => row.id), quartiles,
      priceBounds: { min: Number(bounds._min.priceMinor), max: Number(bounds._max.priceMinor) },
      priceRange: range._count > 1 ? { min: Number(range._min.priceMinor), max: Number(range._max.priceMinor) } : null,
      priceCurrency: range._count ? 'IRT' : null,
      brandCounts: new Map(brandRows.map(row => [row.brandId!, row._count._all])),
      toggles: { available, instant, discounted: 0, rating3: 0, rating4: 0 },
    }
  }, { isolationLevel: 'RepeatableRead' })
}
