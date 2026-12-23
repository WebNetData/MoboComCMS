import {skuContribution} from './sku-contribution'
import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import type { ProductMarginFilter } from '@/modules/store/domain/product-margin-filter'
import { reportCsv } from '@/shared/text/report-csv'
import { storeOrderCostJoins, type AllocatedOrderCosts } from './order-report-costs'

/** Settled Store invoices booked in the period, minus confirmed reversals through the report instant. */
export function settledStoreInvoices(since: Date, now: Date, tag?: string) {
  const from = Prisma.sql`(${since}::timestamptz AT TIME ZONE 'UTC')`
  const through = Prisma.sql`(${now}::timestamptz AT TIME ZONE 'UTC')`
  const scope = tag === undefined
    ? Prisma.sql`(o."productId" IS NOT NULL OR EXISTS (SELECT 1 FROM "OrderLine" l WHERE l."orderId" = o.id))`
    : Prisma.sql`o."saleSource" = 'ONLINE' AND i."saleSource" = 'ONLINE'
      AND o."checkoutCampaign" IS NOT NULL AND (${tag} = '' OR o."checkoutCampaign" = ${tag})`
  return Prisma.sql`
    SELECT o.id AS "orderId", o."checkoutCampaign" AS campaign, i.currency, i."totalMinor" AS gross, i."taxMinor" AS tax,
      i.id AS "invoiceId", i.number AS invoice, i."paidAt", i."discountMinor", i."walletAppliedMinor",
      CASE WHEN i.status = 'REFUNDED' THEN i."totalMinor" ELSE COALESCE(r.amount, 0) + COALESCE(p.amount, 0) END AS refund,
      COALESCE(r.restocked, false) AS restocked
    FROM "Invoice" i JOIN "Order" o ON o.id = i."orderId"
    LEFT JOIN LATERAL (
      SELECT SUM(r."refundMinor") AS amount, BOOL_OR(r.restocked) AS restocked FROM "ReturnRequest" r
      WHERE r."orderId" = o.id AND r.currency = i.currency AND r.status = 'REFUNDED'
        AND r."refundedAt" <= ${through} AND (r."walletTxId" IS NOT NULL OR r."registerAdjustmentId" IS NOT NULL)
    ) r ON true
    LEFT JOIN LATERAL (
      SELECT SUM(-p."amountMinor") AS amount FROM "Payment" p
      WHERE p."invoiceId" = i.id AND p.currency = i.currency AND p.status = 'REFUNDED'
        AND p."amountMinor" < 0 AND p."createdAt" <= ${through} AND p."eventKey" LIKE 'store-adjustment:%'
    ) p ON true
    WHERE ${scope} AND i.status IN ('PAID', 'REFUNDED') AND i."paidAt" BETWEEN ${from} AND ${through}
  `
}

export async function storeDailySales(since: Date, now: Date) {
  return db.$queryRaw<{ currency: string; orders: number; net: string }[]>`
    WITH sales AS (${settledStoreInvoices(since, now)})
    SELECT currency, COUNT(*)::int AS orders, SUM(gross - refund)::text AS net FROM sales GROUP BY currency ORDER BY currency
  `
}

type ProductMarginRow = { sku?:string;variantId?:number|null; productId: number | null; name: string | null; currency: string; orders: number; net: string;
  knownGoodsCost: string; knownShippingCost: string; unknownGoods: number; unknownShipping: number; contribution: string | null } & AllocatedOrderCosts

const PAGE_SIZE = 50

export async function productMargins(since: Date, now: Date, filter: ProductMarginFilter = { query: '', currency: '', sort: 'orders', page: 1 }) {
  if(filter.bySku) return skuContribution(settledStoreInvoices(since,now),filter,PAGE_SIZE,now)
  const order = filter.sort === 'net' ? Prisma.sql`a.currency, SUM(a.gross - a.refund) DESC`
    : filter.sort === 'unknown' ? Prisma.sql`COUNT(*) FILTER (WHERE a."goodsUnknown" OR a."shippingCost" IS NULL OR a.fee IS NULL OR a.expenses IS NULL) DESC`
    : Prisma.sql`COUNT(*) DESC`
  const rows = await db.$queryRaw<ProductMarginRow[]>`
    WITH sales AS (${settledStoreInvoices(since, now)}), attributable AS (
      SELECT a.*, l."productId", l."goodsCost", COALESCE(l."goodsUnknown", true) OR a.restocked AS "goodsUnknown",
        CASE WHEN c."orderId" IS NOT NULL OR (s.id IS NOT NULL AND (s."costMinor" <= 0 OR s.currency <> a.currency)) THEN NULL
          WHEN s.id IS NOT NULL THEN s."costMinor" WHEN l.physical = false THEN 0
          WHEN pickup.status = 'COLLECTED' THEN 0 ELSE NULL END AS "shippingCost", payment_cost.fee, overhead.total AS expenses
      FROM sales a
      LEFT JOIN LATERAL (
        SELECT CASE WHEN COUNT(DISTINCT "productId") = 1 AND COUNT("productId") = COUNT(*) THEN MIN("productId") END AS "productId",
          SUM("unitCostMinor"::numeric * quantity) FILTER (WHERE currency = a.currency AND "sellerStatus" <> 'CANCELLED') AS "goodsCost",
          BOOL_OR("unitCostMinor" IS NULL OR currency <> a.currency OR "sellerStatus" = 'CANCELLED') AS "goodsUnknown",
          BOOL_OR(kind = 'PHYSICAL') AS physical
        FROM "OrderLine" WHERE "orderId" = a."orderId"
      ) l ON true
      LEFT JOIN "Shipment" s ON s."orderId" = a."orderId"
      LEFT JOIN "StorePickup" pickup ON pickup."orderId" = a."orderId"
      LEFT JOIN LATERAL (SELECT "orderId" FROM "ShipmentConsolidationMember" WHERE "orderId" = a."orderId" LIMIT 1) c ON true
      ${storeOrderCostJoins(now)}
    )
    SELECT a."productId", p.name, a.currency, COUNT(*)::int AS orders, SUM(a.gross - a.refund)::text AS net,
      COALESCE(SUM(a."goodsCost"), 0)::text AS "knownGoodsCost", COALESCE(SUM(a."shippingCost"), 0)::text AS "knownShippingCost",
      COUNT(*) FILTER (WHERE a."goodsUnknown")::int AS "unknownGoods", COUNT(*) FILTER (WHERE a."shippingCost" IS NULL)::int AS "unknownShipping",
      COALESCE(SUM(a.fee) FILTER (WHERE a."productId" IS NOT NULL), 0)::text AS "knownPaymentFee",
      COALESCE(SUM(a.expenses) FILTER (WHERE a."productId" IS NOT NULL), 0)::text AS "knownOverheadCost",
      COUNT(*) FILTER (WHERE a.fee IS NULL OR a."productId" IS NULL)::int AS "ordersWithUnknownFee",
      COUNT(*) FILTER (WHERE a.expenses IS NULL OR a."productId" IS NULL)::int AS "ordersWithUnknownOverhead",
      COUNT(*) FILTER (WHERE a.fee IS NULL OR a.expenses IS NULL OR a."productId" IS NULL)::int AS "ordersWithUnknownExtras",
      CASE WHEN a."productId" IS NOT NULL AND EVERY(NOT a."goodsUnknown" AND a."shippingCost" IS NOT NULL
        AND (a.tax = 0 OR a.refund = 0) AND a.fee IS NOT NULL AND a.expenses IS NOT NULL)
        THEN SUM(a.gross - a.refund - a.tax - a."goodsCost" - a."shippingCost" - a.fee - a.expenses)::text END AS "marginAfterCosts",
      CASE WHEN a."productId" IS NOT NULL AND EVERY(NOT a."goodsUnknown" AND a."shippingCost" IS NOT NULL AND (a.tax = 0 OR a.refund = 0))
        THEN SUM(a.gross - a.refund - a.tax - a."goodsCost" - a."shippingCost")::text END AS contribution
    FROM attributable a LEFT JOIN "Product" p ON p.id = a."productId"
    WHERE (${filter.currency} = '' OR a.currency = ${filter.currency})
      AND (${filter.query} = '' OR strpos(lower(p.name), lower(${filter.query})) > 0 OR a."productId"::text = ${filter.query})
    GROUP BY a."productId", p.name, a.currency
    ORDER BY (a."productId" IS NULL) DESC, ${order}, a."productId", a.currency
    LIMIT ${PAGE_SIZE + 1} OFFSET ${(filter.page - 1) * PAGE_SIZE}
  `
  return { bySku:false,rows: rows.slice(0, PAGE_SIZE), page: filter.page, hasMore: rows.length > PAGE_SIZE }
}

export function productMarginCsv(report: Awaited<ReturnType<typeof productMargins>>) {
  return reportCsv([...(report.bySku?['variant_id','sku']:[]),'product_id', 'product', 'currency', 'orders', 'net_minor', 'known_goods_minor', 'known_shipping_minor',
    'orders_unknown_goods', 'orders_unknown_shipping', 'contribution_minor',
    'known_payment_fee_minor', 'known_overhead_minor', 'orders_unknown_payment_fee', 'orders_unknown_overhead',
    'orders_unknown_extras', 'margin_after_costs_minor'], report.rows.map(row => [
    ...(report.bySku?[row.variantId??null,row.sku??'']:[]),row.productId, row.name, row.currency, row.orders, row.net, row.productId === null ? null : row.knownGoodsCost,
    row.productId === null ? null : row.knownShippingCost, row.unknownGoods, row.unknownShipping, row.contribution,
    row.productId === null ? null : row.knownPaymentFee, row.productId === null ? null : row.knownOverheadCost,
    row.ordersWithUnknownFee, row.ordersWithUnknownOverhead,
    row.ordersWithUnknownExtras, row.marginAfterCosts,
  ]))
}
