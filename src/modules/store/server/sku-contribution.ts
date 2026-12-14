import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import type {ProductMarginFilter} from '../domain/product-margin-filter'

type Row = {productId:number|null;variantId:number|null;sku:string;name:string|null;currency:string;orders:number;
  net:string;knownGoodsCost:string;knownShippingCost:string;unknownGoods:number;unknownShipping:number;contribution:string|null}

// An analytical allocation only. A cumulative difference conserves each invoice's integer totals,
// including negative amounts, before grouping, filtering or paging. Never use these figures to settle a sale.
export async function skuContribution(sales:Prisma.Sql,filter:ProductMarginFilter,limit:number){
  const sort=filter.sort==='net'?Prisma.sql`a.currency, SUM(net) DESC`:filter.sort==='unknown'?
    Prisma.sql`COUNT(*) FILTER(WHERE unknown OR freight IS NULL) DESC`:Prisma.sql`COUNT(*) DESC`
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
    ), valid AS (
      SELECT w.*, CASE WHEN EXISTS(SELECT 1 FROM "ShipmentConsolidationMember" m WHERE m."orderId"=w."orderId") THEN NULL
        WHEN s.id IS NOT NULL THEN CASE WHEN s."costMinor">0 AND s.currency=w.currency THEN s."costMinor"::numeric END
        WHEN NOT ships OR p.status='COLLECTED' THEN 0 END AS shipping
      FROM weighted w LEFT JOIN "Shipment" s ON s."orderId"=w."orderId"
      LEFT JOIN "StorePickup" p ON p."orderId"=w."orderId"
      WHERE NOT unreliable AND total>0
    ), allocated AS (
      SELECT "invoiceId","productId","variantId",sku,currency,
        DIV((gross-refund)*through,total)-DIV((gross-refund)*(through-weight),total) AS net,
        DIV(tax*through,total)-DIV(tax*(through-weight),total) AS levy,
        DIV(shipping*through,total)-DIV(shipping*(through-weight),total) AS freight,
        cost,missing OR restocked AS unknown,(tax<>0 AND refund<>0) AS uncertain
      FROM valid
      UNION ALL
      SELECT DISTINCT "invoiceId",NULL::int,NULL::int,'',currency,gross-refund,NULL::numeric,NULL::numeric,NULL::numeric,true,true
      FROM weighted WHERE unreliable OR total IS NULL OR total<=0
    )
    SELECT a."productId",a."variantId",a.sku,p.name,a.currency,COUNT(*)::int AS orders,SUM(net)::text AS net,
      COALESCE(SUM(cost),0)::text AS "knownGoodsCost",COALESCE(SUM(freight),0)::text AS "knownShippingCost",
      COUNT(*) FILTER(WHERE unknown)::int AS "unknownGoods",COUNT(*) FILTER(WHERE freight IS NULL)::int AS "unknownShipping",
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
