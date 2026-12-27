import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { normalizePersian, PERSIAN_SEARCH_LETTERS, searchTokens } from '@/shared/text/persian'

const from = PERSIAN_SEARCH_LETTERS.from + '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩ًٌٍَُِّْٰٕٖٜٟٓٔٗ٘ٙٚٛٝٞـ'
const to = PERSIAN_SEARCH_LETTERS.to + '01234567890123456789'

/** Stream matching IDs in primary-key order. The listing reapplies its full visibility rules in Prisma. */
export async function* catalogSearchBatches(query: string, scope: { audience: string[]; kind?: string; categoryIds?: number[]; files: boolean }, size: number) {
  const phrase = normalizePersian(query)
  const tokens = searchTokens(query)
  if (!phrase || !scope.audience.length) return
  const terms = tokens.length ? tokens : [phrase]
  const expressions = terms.map(term => term.length < 3 && !/\d/.test(term)
    ? Prisma.sql`strpos(' ' || normalized.text, ${' ' + term}) > 0`
    : Prisma.sql`(strpos(normalized.text, ${term}) > 0 OR strpos(replace(normalized.text, ' ', ''), ${term}) > 0)`)
  let before: number | undefined
  for (;;) {
    const matches: { id: number }[] = await db.$queryRaw<{ id: number }[]>`
    SELECT product."id"
    FROM "Product" AS product
    LEFT JOIN "ProductBrand" AS brand ON brand."id" = product."brandId"
    CROSS JOIN LATERAL (
      SELECT regexp_replace(
        translate(lower(concat_ws(' ', product."name", product."nameEn", product."shortDescription", product."sku",
          brand."name", brand."nameEn", brand."slug")),
          ${from}, ${to}),
        '[^[:alnum:]]+', ' ', 'g') AS text
    ) AS normalized
    WHERE product."active" AND product."approval" = 'APPROVED'
      AND product."audienceGroups" IN (${Prisma.join(scope.audience)})
      ${before === undefined ? Prisma.empty : Prisma.sql`AND product."id" < ${before}`}
      ${scope.kind ? Prisma.sql`AND product."kind" = ${scope.kind}` : Prisma.empty}
      ${scope.categoryIds?.length ? Prisma.sql`AND (
        product."categoryId" IN (${Prisma.join(scope.categoryIds)}) OR EXISTS (
          SELECT 1 FROM "ProductCategoryAssignment" AS assignment
          WHERE assignment."productId" = product."id" AND assignment."categoryId" IN (${Prisma.join(scope.categoryIds)})
        ))` : Prisma.empty}
      ${scope.files ? Prisma.sql`AND product."digitalMode" = 'FILES' AND EXISTS (
        SELECT 1 FROM "ProductFile" AS file WHERE file."productId" = product."id" AND file."active"
      )` : Prisma.empty}
      AND (${Prisma.join(expressions, ' AND ')})
    ORDER BY product."id" DESC
    LIMIT ${size}
    `
    if (!matches.length) return
    yield matches.map(row => row.id)
    if (matches.length < size) return
    before = matches[matches.length - 1].id
  }
}
