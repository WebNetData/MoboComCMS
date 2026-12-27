import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { catalogProductScope, catalogProductSearch, type CatalogSqlScope } from '@/modules/store/server/catalog-search'

export const OFFER_VARIANTS = {
  orderBy: { id: 'asc' },
  select: { id: true, active: true, price: true, priceMinor: true, memberPriceMinor: true, compareAtMinor: true, stock: true, attributes: true },
} satisfies NonNullable<Prisma.ProductInclude['variants']>

export const LISTING_SELECT = {
  id: true, categoryId: true, kind: true, digitalMode: true, sellerId: true,
  stock: true, purchaseInfo: true, onlineSalePauses: true, specifications: true,
  currency: true, price: true, priceMinor: true, memberPriceMinor: true, compareAtMinor: true,
  saleEndsAt: true, saleChannel: true, soldCount: true, views: true, createdAt: true,
  variants: OFFER_VARIANTS,
} satisfies Prisma.ProductSelect

export type ListingRow = Prisma.ProductGetPayload<{ select: typeof LISTING_SELECT }>
type Variant = ListingRow['variants'][number]
type RawVariant = Omit<Variant, 'priceMinor' | 'memberPriceMinor' | 'compareAtMinor'> & {
  priceMinor: string
  memberPriceMinor: string
  compareAtMinor: string
}
type Rating = { rating: number; count: number }
type BatchRow = Omit<ListingRow, 'variants'> & {
  brandId: number | null
  included: boolean
  variants: RawVariant[] | null
  average: number | null
  ratingCount: number | null
}

/**
 * Load one bounded batch of offer inputs, without transferring card descriptions, product images or all review rows.
 * Candidates outside the chosen brands contribute only to brand totals, as in the listing's Prisma path.
 */
export async function* postgresListingBatches(scope: CatalogSqlScope, query: string, brands: string[], size: number) {
  const search = query ? Prisma.sql`AND ${catalogProductSearch(query)}` : Prisma.empty
  const allowedBrand = brands.length ? Prisma.sql`WHERE "brandId" IN (
    SELECT id FROM "ProductBrand" WHERE slug = ANY(${brands}::text[])
  )` : Prisma.empty
  let before: number | undefined
  for (;;) {
    const batch: BatchRow[] = await db.$queryRaw<BatchRow[]>`
      WITH candidates AS MATERIALIZED (
        SELECT product.id, product."brandId"
        FROM "Product" AS product
        WHERE ${catalogProductScope(scope)} ${search}
          ${before === undefined ? Prisma.empty : Prisma.sql`AND product.id < ${before}`}
        ORDER BY product.id DESC LIMIT ${size}
      ), chosen AS MATERIALIZED (
        SELECT id FROM candidates ${allowedBrand}
      ), variants AS (
        SELECT v."productId", json_agg(json_build_object(
          'id', v.id, 'active', v.active, 'price', v.price, 'priceMinor', v."priceMinor"::text,
          'memberPriceMinor', v."memberPriceMinor"::text, 'compareAtMinor', v."compareAtMinor"::text,
          'stock', v.stock, 'attributes', v.attributes
        ) ORDER BY v.id) AS variants
        FROM chosen JOIN "ProductVariant" v ON v."productId" = chosen.id
        GROUP BY v."productId"
      ), reviews AS (
        SELECT r."productId", AVG(r.rating)::double precision AS average, COUNT(*)::int AS count
        FROM chosen JOIN "ProductReview" r ON r."productId" = chosen.id AND r.status = 'APPROVED'
        GROUP BY r."productId"
      )
      SELECT c.id, c."brandId", p.id IS NOT NULL AS included, p."categoryId", p.kind, p."digitalMode", p."sellerId",
        p.stock, p."purchaseInfo", p."onlineSalePauses", p.specifications, p.currency,
        p.price, p."priceMinor", p."memberPriceMinor", p."compareAtMinor", p."saleEndsAt", p."saleChannel",
        p."soldCount", p.views, p."createdAt", variants.variants, reviews.average, reviews.count AS "ratingCount"
      FROM candidates c
      LEFT JOIN chosen ON chosen.id = c.id
      LEFT JOIN "Product" p ON p.id = chosen.id
      LEFT JOIN variants ON variants."productId" = p.id
      LEFT JOIN reviews ON reviews."productId" = p.id
      ORDER BY c.id DESC
    `
    if (!batch.length) return
    const rows: ListingRow[] = []
    const rated = new Map<number, Rating>()
    const totals = new Map<number, number>()
    for (const { brandId, included, variants, average, ratingCount, ...row } of batch) {
      if (brandId !== null) totals.set(brandId, (totals.get(brandId) ?? 0) + 1)
      if (!included) continue
      rows.push({ ...row, variants: (variants ?? []).map(variant => ({
        ...variant,
        priceMinor: BigInt(variant.priceMinor),
        memberPriceMinor: BigInt(variant.memberPriceMinor),
        compareAtMinor: BigInt(variant.compareAtMinor),
      })) })
      if (ratingCount) rated.set(row.id, { count: ratingCount, rating: Math.round((average ?? 0) * 10) / 10 })
    }
    const brandRows = [...totals].map(([brandId, count]) => ({ brandId, _count: { _all: count } }))
    yield { rows, brands: brandRows, rated }
    if (batch.length < size) return
    before = batch[batch.length - 1].id
  }
}
