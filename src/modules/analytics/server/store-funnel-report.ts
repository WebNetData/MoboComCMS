import { Prisma } from '@prisma/client'
import { STORE_CHECKOUT_DEVICES, STORE_FUNNEL_STAGES, storeFunnelDimension, type StoreFunnelInput, type StoreFunnelProduct, type StoreFunnelReport } from '@/modules/analytics/domain/store-funnel'
import { db } from '@/platform/database/prisma'
import { lastDays } from '@/shared/time/day'
import { publicProductWhere } from '@/modules/catalog/domain/product-publication'
import { reportCsv } from '@/shared/text/report-csv'

const PAGE_SIZE = 25
type CountRow = {
  productId: number | null
  name: string | null
  views: bigint
  variants: bigint
  cartAdds: bigint
  addresses: bigint
  shippingChoices: bigint
  reviews: bigint
  paidInvoices: bigint
  totalProducts: bigint
  totalViews: string
  totalVariants: string
  totalCartAdds: string
  totalAddresses: string
  totalShippingChoices: string
  totalReviews: string
  totalPaidInvoices: string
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
  const rank = { views: Prisma.sql`r.views`, cartAdds: Prisma.sql`r."cartAdds"`, reviews: Prisma.sql`r.reviews`, paidInvoices: Prisma.sql`r."paidInvoices"` }[input.rank ?? 'views']

  const rows = await db.$queryRaw<CountRow[]>(Prisma.sql`
    WITH events AS (
      SELECT CAST(a.value AS BIGINT) AS "productId",
        split_part(a.dim, ':', 3) AS stage,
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
    ), report AS (
    SELECT p.id AS "productId", p.name,
      CAST(COALESCE(SUM(m.count) FILTER (WHERE m.stage = 'view'), 0) AS BIGINT) AS views,
      CAST(COALESCE(SUM(m.count) FILTER (WHERE m.stage = 'variant'), 0) AS BIGINT) AS variants,
      CAST(COALESCE(SUM(m.count) FILTER (WHERE m.stage = 'cart'), 0) AS BIGINT) AS "cartAdds",
      CAST(COALESCE(SUM(m.count) FILTER (WHERE m.stage = 'address'), 0) AS BIGINT) AS addresses,
      CAST(COALESCE(SUM(m.count) FILTER (WHERE m.stage = 'shipping'), 0) AS BIGINT) AS "shippingChoices",
      CAST(COALESCE(SUM(m.count) FILTER (WHERE m.stage = 'review'), 0) AS BIGINT) AS reviews,
      CAST(COALESCE(SUM(m.count) FILTER (WHERE m.stage = 'paid'), 0) AS BIGINT) AS "paidInvoices"
    FROM (SELECT * FROM events UNION ALL SELECT * FROM paid) m
      JOIN "Product" p ON p.id = m."productId"
    ${match}
    GROUP BY p.id, p.name
    ), totals AS (
      SELECT COUNT(*) AS "totalProducts", COALESCE(SUM(views), 0)::text AS "totalViews",
        COALESCE(SUM("cartAdds"), 0)::text AS "totalCartAdds", COALESCE(SUM(reviews), 0)::text AS "totalReviews",
        COALESCE(SUM(variants), 0)::text AS "totalVariants", COALESCE(SUM(addresses), 0)::text AS "totalAddresses",
        COALESCE(SUM("shippingChoices"), 0)::text AS "totalShippingChoices",
        COALESCE(SUM("paidInvoices"), 0)::text AS "totalPaidInvoices" FROM report
    )
    SELECT r.*, totals.* FROM totals LEFT JOIN LATERAL (
      SELECT * FROM report r ORDER BY ${rank} DESC, r.views DESC, r."paidInvoices" DESC, r."cartAdds" DESC, r.reviews DESC, r."productId"
      LIMIT ${PAGE_SIZE + 1} OFFSET ${(input.page - 1) * PAGE_SIZE}
    ) r ON true
    ORDER BY ${rank} DESC, r.views DESC, r."paidInvoices" DESC, r."cartAdds" DESC, r.reviews DESC, r."productId"
  `)
  const products: StoreFunnelProduct[] = rows.slice(0, PAGE_SIZE).flatMap(row => row.productId !== null && row.name !== null ? [{
    productId: row.productId, name: row.name, views: Number(row.views), cartAdds: Number(row.cartAdds),
    variants: Number(row.variants), addresses: Number(row.addresses), shippingChoices: Number(row.shippingChoices),
    reviews: Number(row.reviews), paidInvoices: Number(row.paidInvoices),
  }] : [])
  const totals = rows[0]
  const publicProducts = products.length ? await db.product.findMany({ where: {
    ...publicProductWhere, id: { in: products.map(row => row.productId) }, access: 'PUBLIC',
  }, select: { id: true, slug: true } }) : []
  return { ...input, days, products, hasMore: rows.length > PAGE_SIZE && input.page < 100,
    publicLinks: Object.fromEntries(publicProducts.map(row => [row.id, '/products/' + encodeURIComponent(row.slug)])),
    totals: { products: Number(totals?.totalProducts ?? 0), views: Number(totals?.totalViews ?? 0), cartAdds: Number(totals?.totalCartAdds ?? 0),
      variants: Number(totals?.totalVariants ?? 0), addresses: Number(totals?.totalAddresses ?? 0), shippingChoices: Number(totals?.totalShippingChoices ?? 0),
      reviews: Number(totals?.totalReviews ?? 0), paidInvoices: Number(totals?.totalPaidInvoices ?? 0) },
  }
}

export function storeFunnelCsv(report: StoreFunnelReport) {
  return reportCsv(['product_id', 'product', 'views', 'cart_additions', 'checkout_reviews', 'product_invoice_pairs', 'variant_selections', 'addresses_quoted', 'shipping_choices'],
    report.products.map(row => [row.productId, row.name, row.views, row.cartAdds, row.reviews, row.paidInvoices, row.variants, row.addresses, row.shippingChoices]))
}
