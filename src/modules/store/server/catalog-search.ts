import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { normalizePersian, PERSIAN_SEARCH_LETTERS, searchTokens } from '@/shared/text/persian'

const from = PERSIAN_SEARCH_LETTERS.from + '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩ًٌٍَُِّْٰٕٖٜٟٓٔٗ٘ٙٚٛٝٞـ'
const to = PERSIAN_SEARCH_LETTERS.to + '01234567890123456789'

export type CatalogSqlScope = { audience: string[]; kind?: string; categoryIds?: number[]; files: boolean; model?: string }

/** Qualify live listing candidates, including extra categories. Used with the product table alias below. */
export function catalogProductScope(scope: CatalogSqlScope) {
  const { audience, categoryIds, kind, files, model } = scope
  if (!audience.length) return Prisma.sql`FALSE`
  return Prisma.sql`product.active AND product.approval = 'APPROVED'
    AND product."audienceGroups" = ANY(${audience}::text[])
    ${kind ? Prisma.sql`AND product.kind = ${kind}` : Prisma.empty}
    ${categoryIds ? Prisma.sql`AND (
      product."categoryId" = ANY(${categoryIds}::int[]) OR EXISTS (
        SELECT 1 FROM "ProductCategoryAssignment" AS assignment
        WHERE assignment."productId" = product.id AND assignment."categoryId" = ANY(${categoryIds}::int[])
      ))` : Prisma.empty}
    ${files ? Prisma.sql`AND product."digitalMode" = 'FILES' AND EXISTS (
      SELECT 1 FROM "ProductFile" AS file WHERE file."productId" = product.id AND file.active
    )` : Prisma.empty}
    ${model !== undefined ? Prisma.sql`AND EXISTS (
      SELECT 1 FROM "ProductDeviceCompatibility" AS device
      WHERE device."productId" = product.id AND device."normalizedModel" = ${model}
        AND device.status = 'COMPATIBLE'
    )` : Prisma.empty}`
}

export function catalogProductSearch(query: string) {
  const phrase = normalizePersian(query)
  const tokens = searchTokens(query)
  if (!phrase) return Prisma.sql`FALSE`
  const terms = tokens.length ? tokens : [phrase]
  const expressions = terms.map(term => term.length < 3 && !/\d/.test(term)
    ? Prisma.sql`strpos(' ' || normalized.text, ${' ' + term}) > 0`
    : Prisma.sql`(strpos(normalized.text, ${term}) > 0 OR strpos(replace(normalized.text, ' ', ''), ${term}) > 0)`)
  return Prisma.sql`EXISTS (
    SELECT 1 FROM (SELECT 1) AS search
    LEFT JOIN "ProductBrand" AS brand ON brand.id = product."brandId"
    CROSS JOIN LATERAL (
      SELECT regexp_replace(
        translate(lower(concat_ws(' ', product."name", product."nameEn", product."shortDescription", product."sku",
          brand."name", brand."nameEn", brand."slug")),
          ${from}, ${to}),
        '[^[:alnum:]]+', ' ', 'g') AS text
    ) AS normalized WHERE ${Prisma.join(expressions, ' AND ')}
  )`
}

/** Stream matching IDs. The listing reapplies broader or additional audience rules in Prisma. */
export async function* catalogSearchBatches(query: string, scope: CatalogSqlScope, size: number) {
  const scopeFilter = catalogProductScope(scope)
  const search = catalogProductSearch(query)
  let before: number | undefined
  for (;;) {
    const matches: { id: number }[] = await db.$queryRaw<{ id: number }[]>`
      SELECT product.id FROM "Product" AS product
      WHERE ${scopeFilter} AND ${search}
        ${before === undefined ? Prisma.empty : Prisma.sql`AND product.id < ${before}`}
      ORDER BY product.id DESC LIMIT ${size}
    `
    if (!matches.length) return
    yield matches.map(row => row.id)
    if (matches.length < size) return
    before = matches[matches.length - 1].id
  }
}
