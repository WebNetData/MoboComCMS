import { db } from '@/platform/database/prisma'
import { tehranDay } from '@/shared/time/day'

type Row = { campaign: string; currency: string; orders: number; grossMinor: string; refundMinor: string; netMinor: string }
const LIMIT = 50

/** Booked sales on the invoice paid day, with refunds recorded through the report time. */
export async function storeCampaignReport(days: number, now = new Date(), page = 1) {
  const start = new Date(`${tehranDay(new Date(now.getTime() - (days - 1) * 86_400_000))}T00:00:00+03:30`)
  const rows = await db.$queryRaw<Row[]>`
    WITH sales AS (
      SELECT o."checkoutCampaign" AS campaign, i.currency, i."totalMinor" AS gross,
        CASE WHEN i.status = 'REFUNDED' THEN i."totalMinor"
        ELSE COALESCE(r.amount, 0) + COALESCE(p.amount, 0) END AS refund
      FROM "Invoice" i JOIN "Order" o ON o.id = i."orderId"
      LEFT JOIN LATERAL (
        SELECT SUM(r."refundMinor") AS amount FROM "ReturnRequest" r
        WHERE r."orderId" = o.id AND r.currency = i.currency AND r.status = 'REFUNDED'
          AND r."refundedAt" <= ${now} AND (r."walletTxId" IS NOT NULL OR r."registerAdjustmentId" IS NOT NULL)
      ) r ON true
      LEFT JOIN LATERAL (
        SELECT SUM(-p."amountMinor") AS amount FROM "Payment" p
        WHERE p."invoiceId" = i.id AND p.currency = i.currency AND p.status = 'REFUNDED'
          AND p."amountMinor" < 0 AND p."createdAt" <= ${now} AND p."eventKey" LIKE 'store-adjustment:%'
      ) p ON true
      WHERE o."checkoutCampaign" IS NOT NULL AND o."saleSource" = 'ONLINE' AND i."saleSource" = 'ONLINE'
        AND i.status IN ('PAID', 'REFUNDED') AND i."paidAt" >= ${start} AND i."paidAt" <= ${now}
    )
    SELECT campaign, currency, COUNT(*)::int AS orders, SUM(gross)::text AS "grossMinor",
      SUM(refund)::text AS "refundMinor", SUM(gross - refund)::text AS "netMinor"
    FROM sales GROUP BY campaign, currency ORDER BY orders DESC, campaign, currency LIMIT ${LIMIT + 1} OFFSET ${(page - 1) * LIMIT}
  `
  return { rows: rows.slice(0, LIMIT), page, hasMore: rows.length > LIMIT }
}
