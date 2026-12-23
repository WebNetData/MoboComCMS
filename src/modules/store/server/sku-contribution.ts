import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import type {ProductMarginFilter} from '../domain/product-margin-filter'
import { storeOrderCostJoins, type AllocatedOrderCosts } from './order-report-costs'

type Row = {productId:number|null;variantId:number|null;sku:string;name:string|null;currency:string;orders:number;
  net:string;knownGoodsCost:string;knownShippingCost:string;unknownGoods:number;unknownShipping:number;contribution:string|null} & AllocatedOrderCosts

// An analytical allocation only. A cumulative difference conserves each invoice's integer totals,
// including negative amounts, before grouping, filtering or paging. Never use these figures to settle a sale.
export async function skuContribution(sales:Prisma.Sql,filter:ProductMarginFilter,limit:number,now:Date){
  const sort=filter.sort==='net'?Prisma.sql`a.currency, SUM(net) DESC`:filter.sort==='unknown'?
    Prisma.sql`COUNT(*) FILTER(WHERE unknown OR freight IS NULL OR fee IS NULL OR expenses IS NULL) DESC`:Prisma.sql`COUNT(*) DESC`
  const rows=await db.$queryRaw<Row[]>`
    WITH sales AS (${sales}), lines AS (
      SELECT a.*, l."productId", l."variantId", COALESCE(l.sku,'') AS sku,
        SUM(l."totalMinor"::numeric) AS weight,
        SUM(l."unitCostMinor"::numeric*l.quantity) AS cost,
        BOOL_OR(l."unitCostMinor" IS NULL) AS missing,
        BOOL_OR(l.kind='PHYSICAL') AS physical,
        BOOL_OR(l.id IS NULL OR l."productId" IS NULL OR l.currency<>a.currency OR l."totalMinor"<0 OR l."sellerStatus"='CANCELLED') AS invalid
      FROM sales a LEFT JOIN "OrderLine" l ON l."orderId"=a."orderId"
      GROUP BY a."invoiceId",a."orderId",a.campaign,a.currency,a.gross,a.tax,a.invoice,a."paidAt",a."discountMinor",a."walletAppliedMinor",a.refund,a.restocked,
        l."productId",l."variantId",l.sku
    ), weighted AS (
      SELECT lines.*, SUM(weight) OVER inv AS total,
        SUM(weight) OVER (inv ORDER BY "productId","variantId",sku ROWS UNBOUNDED PRECEDING) AS through,
        BOOL_OR(invalid) OVER inv AS unreliable, BOOL_OR(physical) OVER inv AS ships
      FROM lines WINDOW inv AS (PARTITION BY "invoiceId")
    ), valid_invoices AS (
      SELECT DISTINCT "invoiceId", "orderId", currency, gross, "walletAppliedMinor"
      FROM weighted WHERE NOT unreliable AND total>0
    ), invoice_costs AS MATERIALIZED (
      SELECT a."invoiceId", payment_cost.fee, overhead.total AS expenses
      FROM valid_invoices a ${storeOrderCostJoins(now)}
    ), valid AS (
      SELECT a.*, CASE WHEN EXISTS(SELECT 1 FROM "ShipmentConsolidationMember" m WHERE m."orderId"=a."orderId") THEN NULL
        WHEN s.id IS NOT NULL THEN CASE WHEN s."costMinor">0 AND s.currency=a.currency THEN s."costMinor"::numeric END
        WHEN NOT ships OR p.status='COLLECTED' THEN 0 END AS shipping, invoice_costs.fee, invoice_costs.expenses
      FROM weighted a JOIN invoice_costs ON invoice_costs."invoiceId"=a."invoiceId"
      LEFT JOIN "Shipment" s ON s."orderId"=a."orderId"
      LEFT JOIN "StorePickup" p ON p."orderId"=a."orderId"
      WHERE NOT unreliable AND total>0
    ), allocated AS (
      SELECT "invoiceId","productId","variantId",sku,currency,
        DIV((gross-refund)*through,total)-DIV((gross-refund)*(through-weight),total) AS net,
        DIV(tax*through,total)-DIV(tax*(through-weight),total) AS levy,
        DIV(shipping*through,total)-DIV(shipping*(through-weight),total) AS freight,
        DIV(fee*through,total)-DIV(fee*(through-weight),total) AS fee,
        DIV(expenses*through,total)-DIV(expenses*(through-weight),total) AS expenses,
        cost,missing OR restocked AS unknown,(tax<>0 AND refund<>0) AS uncertain
      FROM valid
      UNION ALL
      SELECT DISTINCT "invoiceId",NULL::int,NULL::int,'',currency,gross-refund,
        NULL::numeric,NULL::numeric,NULL::numeric,NULL::numeric,NULL::numeric,true,true
      FROM weighted WHERE unreliable OR total IS NULL OR total<=0
    )
    SELECT a."productId",a."variantId",a.sku,p.name,a.currency,COUNT(*)::int AS orders,SUM(net)::text AS net,
      COALESCE(SUM(cost),0)::text AS "knownGoodsCost",COALESCE(SUM(freight),0)::text AS "knownShippingCost",
      COUNT(*) FILTER(WHERE unknown)::int AS "unknownGoods",COUNT(*) FILTER(WHERE freight IS NULL)::int AS "unknownShipping",
      COALESCE(SUM(fee),0)::text AS "knownPaymentFee", COALESCE(SUM(expenses),0)::text AS "knownOverheadCost",
      COUNT(*) FILTER(WHERE fee IS NULL)::int AS "ordersWithUnknownFee",
      COUNT(*) FILTER(WHERE expenses IS NULL)::int AS "ordersWithUnknownOverhead",
      COUNT(*) FILTER(WHERE fee IS NULL OR expenses IS NULL)::int AS "ordersWithUnknownExtras",
      CASE WHEN EVERY(NOT unknown AND NOT uncertain AND freight IS NOT NULL AND fee IS NOT NULL AND expenses IS NOT NULL)
        THEN SUM(net-levy-cost-freight-fee-expenses)::text END AS "marginAfterCosts",
      CASE WHEN EVERY(NOT unknown AND NOT uncertain AND freight IS NOT NULL)
        THEN SUM(net-levy-cost-freight)::text END AS contribution
    FROM allocated a LEFT JOIN "Product" p ON p.id=a."productId"
    WHERE (${filter.currency}='' OR a.currency=${filter.currency}) AND
      (${filter.query}='' OR strpos(lower(p.name),lower(${filter.query}))>0 OR a."productId"::text=${filter.query} OR strpos(lower(a.sku),lower(${filter.query}))>0)
    GROUP BY a."productId",a."variantId",a.sku,p.name,a.currency
    ORDER BY (a."productId" IS NULL) DESC,${sort},a."productId",a."variantId",a.sku,a.currency
    LIMIT ${limit+1} OFFSET ${(filter.page-1)*limit}
  `
  return {rows:rows.slice(0,limit),page:filter.page,hasMore:rows.length>limit,bySku:true}
}
