import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import type { ShopQuery } from '@/modules/store/domain/store'
import { catalogProductScope, type CatalogSqlScope } from '@/modules/store/server/catalog-search'

import { LISTING_SELECT, type ListingRow } from '@/modules/store/server/catalog-listing-batches'

const order: Record<ShopQuery['sort'], Prisma.Sql> = {
  cheap: Prisma.sql`"priceMinor" ASC`,
  expensive: Prisma.sql`"priceMinor" DESC`,
  discount: Prisma.sql`discount DESC, "priceMinor" ASC`,
  newest: Prisma.sql`"createdAt" DESC`,
  bestselling: Prisma.sql`"soldCount" DESC`,
  views: Prisma.sql`views DESC`,
}

type Result = {
  total: number
  page: number
  pages: number
  visibleIds: number[]
  quartiles: bigint[]
  boundMin: bigint | null
  boundMax: bigint | null
  rangeMin: bigint | null
  rangeMax: bigint | null
  priceCount: number
  available: number
  discounted: number
  rating3: number
  rating4: number
  instant: number
  brands: { id: number; count: number }[]
}

type Offer = { price: number; inStock: boolean; discount: number; currency: string }
type Override = { id: number; price: number; available: boolean; discount: number }

// For standard online offers a parent with variants advertises the cheapest in-stock
// active choice, or the cheapest active choice if the parent or all choices are sold out.
// No active choices means the parent price is shown as unavailable. Discount, pause,
// preorder and legacy price inputs stay with publicProductOffer.
const variantSummary = Prisma.sql`LEFT JOIN LATERAL (
  SELECT COUNT(*) AS choices,
    MIN(v."priceMinor") FILTER (WHERE v.active) AS advertised,
    MIN(v."priceMinor") FILTER (WHERE v.active AND v.stock <> 0) AS purchasable,
    BOOL_OR(v.active AND (v."priceMinor" <= 0 OR v."compareAtMinor" <> 0)) AS special,
    BOOL_OR(v.active AND v.attributes <> '{}') AS attributes
  FROM "ProductVariant" v WHERE v."productId" = product.id
) variants ON TRUE`

const needsOffer = Prisma.sql`product."purchaseInfo" <> '{}' OR product."onlineSalePauses" <> '[]'
  OR product."compareAtMinor" <> 0 OR product."priceMinor" <= 0
  OR variants.special IS TRUE`

/** Keep the common case to one statement. For sparse exceptions only, evaluate the actual
 * offers and the surrounding page in the same snapshot. Dense exceptional catalogs use bounded batches. */
export async function simplePage(query: ShopQuery, scope: CatalogSqlScope, size: number, paused: boolean, evaluate: (row: ListingRow) => Offer) {
  if (query.q || query.rating || query.discounted || query.instant || Object.keys(query.specs).length || paused) return null
  const filter = query.brands.length ? Prisma.sql`"brandId" IN (
    SELECT id FROM "ProductBrand" WHERE slug = ANY(${query.brands}::text[])
  )` : Prisma.sql`TRUE`
  const direct = await snapshot(db, query, scope, size, filter, [])
  if (direct) return direct
  return db.$transaction(async tx => {
    const ids = await tx.$queryRaw<{ id: number }[]>`
      SELECT product.id FROM "Product" product ${variantSummary}
      WHERE ${catalogProductScope(scope)} AND ${filter} AND (${needsOffer}) LIMIT 129`
    if (!ids.length || ids.length > 128) return null
    const rows = await tx.product.findMany({ where: { id: { in: ids.map(row => row.id) } }, select: LISTING_SELECT })
    const overrides: Override[] = []
    for (const row of rows) {
      const offer = evaluate(row)
      if (offer.currency !== 'IRT' || !Number.isSafeInteger(offer.price)) return null
      overrides.push({ id: row.id, price: offer.price, available: offer.inStock, discount: offer.discount })
    }
    return snapshot(tx, query, scope, size, filter, overrides)
  }, { isolationLevel: 'RepeatableRead' })
}

async function snapshot(tx: Prisma.TransactionClient, query: ShopQuery, scope: CatalogSqlScope, size: number, filter: Prisma.Sql, overrides: Override[]) {
  const price = Prisma.sql`TRUE
    ${query.min ? Prisma.sql`AND "priceMinor" >= ${BigInt(Math.ceil(query.min))}` : Prisma.empty}
    ${query.max ? Prisma.sql`AND "priceMinor" <= ${BigInt(Math.floor(query.max))}` : Prisma.empty}`
  const include = query.available ? Prisma.sql`available` : Prisma.sql`TRUE`

  const [result] = await tx.$queryRaw<Result[]>`
    WITH scope AS MATERIALIZED (
      SELECT product.id, product."brandId", COALESCE(o.price, CASE WHEN product.stock <> 0 THEN variants.purchasable END,
          variants.advertised, product."priceMinor") AS "priceMinor",
        product.stock, product.currency, COALESCE(o.available, product.stock <> 0 AND
          (variants.choices = 0 OR variants.purchasable IS NOT NULL)) AS available,
        COALESCE(o.discount, 0) AS discount, o.id IS NULL AND (${needsOffer}) AS unresolved,
        product."createdAt", product."soldCount", product.views, product.kind, product."digitalMode",
        product.specifications, product."categoryId", variants.attributes
      FROM "Product" AS product ${variantSummary}
      LEFT JOIN jsonb_to_recordset(${JSON.stringify(overrides)}::jsonb)
        AS o(id int, price bigint, available boolean, discount int) ON o.id = product.id
      WHERE ${catalogProductScope(scope)}
    ), chosen AS MATERIALIZED (
      SELECT * FROM scope WHERE ${filter}
    ), stats AS (
      SELECT COUNT(*) FILTER (WHERE ${include} AND ${price})::int AS total,
        COUNT(*) FILTER (WHERE available AND ${price})::int AS available,
        COUNT(*) FILTER (WHERE discount > 0 AND ${include} AND ${price})::int AS discounted,
        COUNT(*) FILTER (WHERE stock > 0 AND kind = 'VIRTUAL' AND "digitalMode" = 'CODES' AND ${include} AND ${price})::int AS instant,
        MIN("priceMinor") AS "boundMin", MAX("priceMinor") AS "boundMax",
        MIN("priceMinor") FILTER (WHERE ${include}) AS "rangeMin", MAX("priceMinor") FILTER (WHERE ${include}) AS "rangeMax",
        COUNT(*) FILTER (WHERE ${include} AND "priceMinor" > 0)::int AS "positiveCount",
        COUNT(*) FILTER (WHERE ${include})::int AS "priceCount"
      FROM chosen
    ), pages AS (
      SELECT *, GREATEST(1, (total + ${size} - 1) / ${size})::int AS pages FROM stats
    ), pagination AS (
      SELECT *, LEAST(${query.page}, pages)::int AS page FROM pages
    ), eligible AS (
      SELECT NOT EXISTS (
        SELECT 1 FROM chosen WHERE currency <> 'IRT'
          OR unresolved OR "priceMinor" > ${BigInt(Number.MAX_SAFE_INTEGER)}
          OR ((specifications <> '{}' OR attributes IS TRUE) AND EXISTS (
            SELECT 1 FROM chosen c JOIN "ProductCategory" cat ON cat.id = c."categoryId"
            WHERE cat."attributeGroupId" IS NOT NULL OR cat."parentId" IS NOT NULL
          ))
      ) AS simple
    ), scores AS (
      SELECT round(avg(r.rating), 1) AS score
      FROM chosen JOIN "ProductReview" r ON r."productId" = chosen.id
      WHERE r.status = 'APPROVED' AND ${include} AND ${price} GROUP BY chosen.id
    )
    SELECT pagination.*,
      (SELECT COUNT(*)::int FROM scores WHERE score >= 3) AS "rating3",
      (SELECT COUNT(*)::int FROM scores WHERE score >= 4) AS "rating4",
      ARRAY(SELECT id FROM chosen WHERE ${include} AND ${price}
        ORDER BY available DESC, ${order[query.sort]}, id DESC
        OFFSET (SELECT (page - 1) * ${size} FROM pagination) LIMIT ${size}) AS "visibleIds",
      ARRAY(SELECT "priceMinor" FROM (
        SELECT "priceMinor", row_number() OVER (ORDER BY "priceMinor") AS position
        FROM chosen WHERE ${include} AND "priceMinor" > 0 AND pagination."positiveCount" >= 6
      ) ranked
      WHERE position = ANY(ARRAY[
        1 + (pagination."positiveCount" - 1) / 4,
        1 + (pagination."positiveCount" - 1) / 2,
        1 + (pagination."positiveCount" - 1) * 3 / 4
      ])) AS quartiles,
      COALESCE((SELECT json_agg(brand) FROM (
        SELECT "brandId" AS id, COUNT(*)::int AS count
        FROM scope WHERE "brandId" IS NOT NULL GROUP BY "brandId"
      ) brand), '[]'::json) AS brands
    FROM eligible CROSS JOIN pagination WHERE eligible.simple
  `
  if (!result) return null
  return {
    total: result.total, page: result.page, pages: result.pages, visibleIds: result.visibleIds,
    quartiles: result.quartiles.map(Number),
    priceBounds: { min: Number(result.boundMin), max: Number(result.boundMax) },
    priceRange: result.priceCount > 1 ? { min: Number(result.rangeMin), max: Number(result.rangeMax) } : null,
    priceCurrency: result.priceCount ? 'IRT' : null,
    brandCounts: new Map(result.brands.map(({ id, count }) => [id, count])),
    toggles: { available: result.available, instant: result.instant, discounted: result.discounted, rating3: result.rating3, rating4: result.rating4 },
  }
}
