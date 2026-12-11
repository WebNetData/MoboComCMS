import { db } from '@/platform/database/prisma'
import { getStoreSettings } from '@/modules/store/server/catalog'

type SupplyRow = {
  productId: number; variantId: number | null; name: string; variant: string; stock: number;
  sold: string; waiting: number; incoming: string; expected: string; suggested: string
}

export async function planStockPurchases(leadInput: unknown, now = new Date()) {
  const parsed = Number(leadInput)
  const leadDays = Number.isInteger(parsed) && parsed >= 1 && parsed <= 90 ? parsed : 14
  const since = new Date(+now - 30 * 86400_000)
  const horizon = new Date(+now + leadDays * 86400_000)
  const { lowStockDefault } = await getStoreSettings()
  const rows = await db.$queryRaw<SupplyRow[]>`
    WITH items AS (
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
      WHERE i.status = 'PAID' AND i."paidAt" BETWEEN ${since} AND ${now} AND l.kind = 'PHYSICAL' AND l."sellerStatus" <> 'CANCELLED'
      GROUP BY l."productId", l."variantId"
    ), pending AS (
      SELECT "productId", NULLIF("variantId", 0) AS "variantId", COUNT(*)::int AS quantity
      FROM "StockAlert" WHERE "notifiedAt" IS NULL GROUP BY 1, 2
    ), purchase AS (
      SELECT l."productId", l."variantId", SUM(l.quantity-l."receivedQuantity") AS incoming,
        SUM(l.quantity-l."receivedQuantity") FILTER (WHERE p."expectedAt" BETWEEN ${now} AND ${horizon}) AS expected
      FROM "StockPurchaseLine" l JOIN "StockPurchase" p ON p.id=l."purchaseId"
      WHERE p.status IN ('OPEN','PARTIAL') GROUP BY 1, 2
    ), plans AS (
      SELECT i.*, COALESCE(s.quantity, 0) AS sold, COALESCE(w.quantity, 0) AS waiting,
        COALESCE(p.incoming, 0) AS incoming, COALESCE(p.expected, 0) AS expected,
        GREATEST(i.minimum, CEIL(COALESCE(s.quantity,0)::numeric * ${leadDays} / 30), COALESCE(w.quantity,0)) - i.stock - COALESCE(p.expected,0) AS suggested
      FROM items i
        LEFT JOIN sold s ON s."productId" = i."productId" AND s."variantId" IS NOT DISTINCT FROM i."variantId"
        LEFT JOIN pending w ON w."productId" = i."productId" AND w."variantId" IS NOT DISTINCT FROM i."variantId"
        LEFT JOIN purchase p ON p."productId" = i."productId" AND p."variantId" IS NOT DISTINCT FROM i."variantId"
      WHERE i.stock >= 0
    )
    SELECT "productId", "variantId", name, variant, stock, sold::text, waiting, incoming::text, expected::text, suggested::text
    FROM plans WHERE plans.suggested > 0 ORDER BY plans.suggested DESC, "productId", "variantId" LIMIT 51
  `
  return { leadDays, rows: rows.slice(0, 50), hasMore: rows.length > 50 }
}
