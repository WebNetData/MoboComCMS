import { db } from '@/platform/database/prisma'
import { settledStoreInvoices } from '@/modules/store/server/sales-ledger-report'
import { StoreError } from '@/modules/store/domain/store'

type ContributionRow = {
  orderId: number; invoice: string; currency: string; gross: string; refund: string; discount: string;
  tax: string; goods: string | null; shipping: string | null; fee: string | null; contribution: string | null
}
const PAGE_SIZE = 25

export async function orderContributionReport(days: number, page: number, orderId: number, now = new Date()) {
  if (!Number.isInteger(days) || days < 1 || days > 366 || !Number.isInteger(page) || page < 1 || page > 1000 ||
      !Number.isInteger(orderId) || orderId < 0 || orderId > 2_147_483_647) throw new StoreError('فیلتر گزارش حاشیهٔ سفارش معتبر نیست', 422)
  const since = new Date(now.getTime() - days * 86400_000)
  const rows = await db.$queryRaw<ContributionRow[]>`
    WITH sales AS (${settledStoreInvoices(since, now)}), selected AS (
      SELECT * FROM sales WHERE (${orderId} = 0 OR "orderId" = ${orderId})
      ORDER BY "paidAt" DESC, "orderId" DESC LIMIT ${PAGE_SIZE + 1} OFFSET ${(page - 1) * PAGE_SIZE}
    ), cost AS (
      SELECT a.*,
        CASE WHEN lines."allKnown" AND NOT a.restocked THEN lines.cost END AS goods,
        CASE WHEN EXISTS (SELECT 1 FROM "ShipmentConsolidationMember" c WHERE c."orderId" = a."orderId") THEN NULL
          WHEN s.id IS NOT NULL AND s.currency = a.currency AND s."costMinor" > 0 THEN s."costMinor"
          WHEN s.id IS NULL AND (lines.physical = false OR pickup.status = 'COLLECTED') THEN 0 END AS shipping,
        CASE WHEN payments.count > 0 AND payments."allKnown" THEN payments.fee
          WHEN payments.count = 0 AND a."walletAppliedMinor" >= a.gross THEN 0 END AS fee
      FROM selected a
      LEFT JOIN LATERAL (
        SELECT SUM(l."unitCostMinor"::numeric * l.quantity) AS cost,
          BOOL_AND(l."unitCostMinor" IS NOT NULL AND l.currency = a.currency AND l."sellerStatus" <> 'CANCELLED') AS "allKnown",
          BOOL_OR(l.kind = 'PHYSICAL') AS physical
        FROM "OrderLine" l WHERE l."orderId" = a."orderId"
      ) lines ON true
      LEFT JOIN LATERAL (
        SELECT COUNT(*) AS count, SUM(p."feeMinor") AS fee,
          BOOL_AND(p.currency = a.currency AND (p."feeMinor" <> 0 OR p.fee = 0)) AS "allKnown"
        FROM "Payment" p WHERE p."invoiceId" = a."invoiceId" AND p.status = 'CONFIRMED' AND p."amountMinor" > 0
          AND COALESCE(p."eventKey", '') NOT LIKE 'store-adjustment:%'
      ) payments ON true
      LEFT JOIN "Shipment" s ON s."orderId" = a."orderId"
      LEFT JOIN "StorePickup" pickup ON pickup."orderId" = a."orderId"
    )
    SELECT "orderId", invoice, currency, gross::text, refund::text, "discountMinor"::text AS discount,
      tax::text, goods::text, shipping::text, fee::text,
      CASE WHEN tax = 0 OR refund = 0 THEN (gross - refund - tax - goods - shipping - fee)::text END AS contribution
    FROM cost ORDER BY "paidAt" DESC, "orderId" DESC
  `
  return { rows: rows.slice(0, PAGE_SIZE), page, hasMore: rows.length > PAGE_SIZE, orderId }
}
