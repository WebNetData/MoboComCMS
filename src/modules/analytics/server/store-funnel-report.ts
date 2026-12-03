import { Prisma } from '@prisma/client'
import { STORE_CHECKOUT_DEVICES, STORE_FUNNEL_STAGES, storeFunnelDimension, type StoreFunnelInput, type StoreFunnelProduct, type StoreFunnelReport } from '@/modules/analytics/domain/store-funnel'
import { db } from '@/platform/database/prisma'
import { lastDays } from '@/shared/time/day'

const PAGE_SIZE = 25
type CountRow = Omit<StoreFunnelProduct, 'views' | 'cartAdds' | 'reviews' | 'paidInvoices'> & {
  views: bigint
  cartAdds: bigint
  reviews: bigint
  paidInvoices: bigint
}

/** Counts one online paid invoice per distinct purchased product, by actual paid day. */
export async function storeFunnelReport(days: number, input: StoreFunnelInput, now = new Date()): Promise<StoreFunnelReport> {
  const range = lastDays(days, now)
  const from = new Date(`${range[0]}T00:00:00+03:30`)
  const to = new Date(new Date(`${range[range.length - 1]}T00:00:00+03:30`).getTime() + 86_400_000)
  const devices = input.device === 'all' ? STORE_CHECKOUT_DEVICES : input.device === 'unknown' ? [] : [input.device]
  const dimensions = STORE_FUNNEL_STAGES.flatMap(stage => devices.map(device => storeFunnelDimension(stage, device)))
  const eventFilter = dimensions.length ? Prisma.sql`a.dim IN (${Prisma.join(dimensions)})` : Prisma.sql`1 = 0`
  const invoiceDevice = input.device === 'all' ? Prisma.empty
    : input.device === 'unknown' ? Prisma.sql`AND o."checkoutDevice" IS NULL`
      : Prisma.sql`AND o."checkoutDevice" = ${input.device}`
  const match = input.query ? Prisma.sql`WHERE lower(p.name) LIKE lower(${`%${input.query.replace(/[!%_]/g, character => '!' + character)}%`}) ESCAPE '!'` : Prisma.empty

  const rows = await db.$queryRaw<CountRow[]>(Prisma.sql`
    WITH events AS (
      SELECT CAST(a.value AS BIGINT) AS "productId",
        CASE WHEN a.dim LIKE '%:view' THEN 'view' WHEN a.dim LIKE '%:cart' THEN 'cart' ELSE 'review' END AS stage,
        CAST(SUM(a.count) AS BIGINT) AS count
      FROM "AnalyticsDimension" a
      WHERE ${eventFilter} AND a.day IN (${Prisma.join(range)})
      GROUP BY 1, 2
    ), paidInvoices AS (
      SELECT i.id, i."orderId", COALESCE(i."productId", o."productId") AS "productId"
      FROM "Invoice" i
        LEFT JOIN "Order" o ON o.id = i."orderId"
      WHERE i.status = 'PAID' AND i."saleSource" = 'ONLINE' AND i."paidAt" >= ${from} AND i."paidAt" < ${to}
        AND (o.id IS NULL OR o."saleSource" = 'ONLINE')
        ${invoiceDevice}
    ), paidProducts AS (
      SELECT i.id, l."productId" FROM paidInvoices i
        JOIN "OrderLine" l ON l."orderId" = i."orderId" AND l."productId" IS NOT NULL
      UNION
      SELECT id, "productId" FROM paidInvoices WHERE "productId" IS NOT NULL
    ), paid AS (
      SELECT "productId", 'paid' AS stage, CAST(COUNT(*) AS BIGINT) AS count FROM paidProducts GROUP BY "productId"
    )
    SELECT p.id AS "productId", p.name,
      CAST(COALESCE(SUM(m.count) FILTER (WHERE m.stage = 'view'), 0) AS BIGINT) AS views,
      CAST(COALESCE(SUM(m.count) FILTER (WHERE m.stage = 'cart'), 0) AS BIGINT) AS "cartAdds",
      CAST(COALESCE(SUM(m.count) FILTER (WHERE m.stage = 'review'), 0) AS BIGINT) AS reviews,
      CAST(COALESCE(SUM(m.count) FILTER (WHERE m.stage = 'paid'), 0) AS BIGINT) AS "paidInvoices"
    FROM (SELECT * FROM events UNION ALL SELECT * FROM paid) m
      JOIN "Product" p ON p.id = m."productId"
    ${match}
    GROUP BY p.id, p.name
    ORDER BY views DESC, "paidInvoices" DESC, "cartAdds" DESC, reviews DESC, p.id
    LIMIT ${PAGE_SIZE + 1} OFFSET ${(input.page - 1) * PAGE_SIZE}
  `)
  const products = rows.slice(0, PAGE_SIZE).map(row => ({
    productId: row.productId, name: row.name,
    views: Number(row.views), cartAdds: Number(row.cartAdds), reviews: Number(row.reviews), paidInvoices: Number(row.paidInvoices),
  }))
  return { ...input, days, products, hasMore: rows.length > PAGE_SIZE && input.page < 100 }
}
