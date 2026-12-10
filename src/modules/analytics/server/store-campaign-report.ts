import { db } from '@/platform/database/prisma'
import { tehranDay } from '@/shared/time/day'
import { settledStoreInvoices } from '@/modules/store/server/sales-ledger-report'

type Row = { campaign: string; currency: string; orders: number; grossMinor: string; refundMinor: string; netMinor: string }
const LIMIT = 50

/** Booked sales on the invoice paid day, with refunds recorded through the report time. */
export async function storeCampaignReport(days: number, now = new Date(), page = 1, tag?: string, startAt?: Date) {
  const start = startAt ?? new Date(`${tehranDay(new Date(now.getTime() - (days - 1) * 86_400_000))}T00:00:00+03:30`)
  const rows = await db.$queryRaw<Row[]>`
    WITH sales AS (${settledStoreInvoices(start, now, tag ?? '')})
    SELECT campaign, currency, COUNT(*)::int AS orders, SUM(gross)::text AS "grossMinor",
      SUM(refund)::text AS "refundMinor", SUM(gross - refund)::text AS "netMinor"
    FROM sales GROUP BY campaign, currency ORDER BY orders DESC, campaign, currency LIMIT ${LIMIT + 1} OFFSET ${(page - 1) * LIMIT}
  `
  return { rows: rows.slice(0, LIMIT), page, hasMore: rows.length > LIMIT }
}
