import { db } from '@/platform/database/prisma'
import { getStoreSettings } from '@/modules/store/server/catalog'

type SupplyRow = {
  productId: number; variantId: number | null; name: string; variant: string; stock: number;
  sold: string; waiting: number; incoming: string; expected: string; suggested: string
  stockDays: string | null; runsOutBeforeSupply: boolean
}

export async function planStockPurchases(leadInput: unknown, now = new Date()) {
  const historyDays = 30
  const secondsPerDay = 86_400
  const parsed = Number(leadInput)
  const leadDays = Number.isInteger(parsed) && parsed >= 1 && parsed <= 90 ? parsed : 14
  const since = new Date(+now - historyDays * secondsPerDay * 1000)
  const horizon = new Date(+now + leadDays * secondsPerDay * 1000)
  const { lowStockDefault } = await getStoreSettings()
  const rows = await db.$queryRaw<SupplyRow[]>`
    WITH bounds AS (
      SELECT ${since.toISOString()}::timestamptz AT TIME ZONE 'UTC' AS history_start,
        ${now.toISOString()}::timestamptz AT TIME ZONE 'UTC' AS report_time,
        ${horizon.toISOString()}::timestamptz AT TIME ZONE 'UTC' AS horizon
    ), items AS (
      SELECT p.id AS "productId", v.id AS "variantId", p.name, COALESCE(v.name, '') AS variant,
        CASE WHEN v.stock >= 0 AND p.stock >= 0 THEN LEAST(v.stock,p.stock)
          WHEN v.stock >= 0 THEN v.stock ELSE p.stock END AS stock,
        COALESCE(NULLIF(p."lowStockAt", 0), ${lowStockDefault}) AS minimum
      FROM "Product" p LEFT JOIN "ProductVariant" v ON v."productId" = p.id AND v.active
      WHERE p.active AND p.approval = 'APPROVED' AND p.kind = 'PHYSICAL'
        AND (v.id IS NOT NULL OR NOT EXISTS (SELECT 1 FROM "ProductVariant" allv WHERE allv."productId" = p.id))
    ), sold AS (
      SELECT l."productId", l."variantId", SUM(l.quantity)::bigint AS quantity
      FROM "OrderLine" l JOIN "Invoice" i ON i."orderId" = l."orderId"
      CROSS JOIN bounds
      WHERE i.status = 'PAID' AND i."paidAt" BETWEEN bounds.history_start AND bounds.report_time
        AND l.kind = 'PHYSICAL' AND l."sellerStatus" <> 'CANCELLED'
      GROUP BY l."productId", l."variantId"
    ), pending AS (
      SELECT "productId", NULLIF("variantId", 0) AS "variantId", COUNT(*)::int AS quantity
      FROM "StockAlert" WHERE "notifiedAt" IS NULL GROUP BY 1, 2
    ), purchase_lines AS (
      SELECT l."productId", l."variantId", l.quantity-l."receivedQuantity" AS quantity, p."expectedAt" AS due,
        location.active AND location."sellsOnline" AND NOT location."isQuarantine" AS online
      FROM "StockPurchaseLine" l JOIN "StockPurchase" p ON p.id=l."purchaseId"
      JOIN "StockLocation" location ON location.id = p."locationId"
      WHERE p.status IN ('OPEN','PARTIAL') AND l.quantity > l."receivedQuantity"
    ), purchase AS (
      SELECT "productId", "variantId", SUM(quantity) AS incoming,
        SUM(quantity) FILTER (WHERE online AND due BETWEEN bounds.report_time AND bounds.horizon) AS expected
      FROM purchase_lines CROSS JOIN bounds GROUP BY 1, 2
    ), receipts AS (
      SELECT "productId", "variantId", due, SUM(quantity) AS quantity
      FROM purchase_lines CROSS JOIN bounds
      WHERE online AND due BETWEEN bounds.report_time AND bounds.horizon GROUP BY 1, 2, 3
    ), scheduled AS (
      SELECT "productId", "variantId", due, COALESCE(SUM(quantity) OVER (
        PARTITION BY "productId", "variantId" ORDER BY due ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
      ), 0) AS supply_before
      FROM receipts
    ), projected_gaps AS (
      SELECT DISTINCT r."productId", r."variantId"
      FROM scheduled r
      JOIN sold s ON r."productId" = s."productId" AND r."variantId" IS NOT DISTINCT FROM s."variantId"
      JOIN items i ON r."productId" = i."productId" AND r."variantId" IS NOT DISTINCT FROM i."variantId"
      CROSS JOIN bounds
      WHERE i.stock >= 0 AND (i.stock + r.supply_before) * ${historyDays * secondsPerDay}
        < s.quantity::numeric * EXTRACT(EPOCH FROM (r.due - bounds.report_time))
    ), plans AS (
      SELECT i.*, COALESCE(s.quantity, 0) AS sold, COALESCE(w.quantity, 0) AS waiting,
        COALESCE(p.incoming, 0) AS incoming, COALESCE(p.expected, 0) AS expected,
        GREATEST(i.minimum, CEIL(COALESCE(s.quantity,0)::numeric * ${leadDays} / ${historyDays}), COALESCE(w.quantity,0)) - i.stock - COALESCE(p.expected,0) AS suggested,
        FLOOR(i.stock::numeric * ${historyDays} / NULLIF(s.quantity,0)) AS stock_days,
        (g."productId" IS NOT NULL OR
          (i.stock + COALESCE(p.expected, 0))::numeric * ${historyDays} < COALESCE(s.quantity, 0)::numeric * ${leadDays}) AS runs_out_before_supply
      FROM items i
        LEFT JOIN sold s ON s."productId" = i."productId" AND s."variantId" IS NOT DISTINCT FROM i."variantId"
        LEFT JOIN pending w ON w."productId" = i."productId" AND w."variantId" IS NOT DISTINCT FROM i."variantId"
        LEFT JOIN purchase p ON p."productId" = i."productId" AND p."variantId" IS NOT DISTINCT FROM i."variantId"
        LEFT JOIN projected_gaps g ON g."productId" = i."productId" AND g."variantId" IS NOT DISTINCT FROM i."variantId"
      WHERE i.stock >= 0
    )
    SELECT "productId", "variantId", name, variant, stock, sold::text, waiting, incoming::text, expected::text,
      GREATEST(suggested, 0)::text AS suggested, stock_days::text AS "stockDays", runs_out_before_supply AS "runsOutBeforeSupply"
    FROM plans WHERE suggested > 0 OR runs_out_before_supply
    ORDER BY runs_out_before_supply DESC, GREATEST(plans.suggested, 0) DESC, stock_days NULLS LAST, "productId", "variantId" LIMIT 51
  `
  return { leadDays, rows: rows.slice(0, 50), hasMore: rows.length > 50 }
}
