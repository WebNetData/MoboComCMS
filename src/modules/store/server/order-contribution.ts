import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { settledStoreInvoices } from '@/modules/store/server/sales-ledger-report'
import { StoreError } from '@/modules/store/domain/store'
import { invoiceContributionCosts } from '@/modules/store/server/order-report-costs'

type ContributionRow = {
  orderId: number; invoice: string; currency: string; gross: string; refund: string; discount: string;
  tax: string; goods: string | null; shipping: string | null; fee: string | null; contribution: string | null
  overhead: string | null; marginAfterOverhead: string | null
  overheadVersion: number; packaging: string | null; handling: string | null; other: string | null; overheadNote: string | null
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
      ${invoiceContributionCosts(Prisma.sql`SELECT * FROM selected`, now)}
    ), calculated AS (
      SELECT *, CASE WHEN tax = 0 OR refund = 0 THEN gross - refund - tax - goods - shipping - fee END AS contribution,
        packaging + handling + other AS overhead FROM cost
    )
    SELECT "orderId", invoice, currency, gross::text, refund::text, "discountMinor"::text AS discount,
      tax::text, goods::text, shipping::text, fee::text,
      contribution::text, overhead::text, (contribution - overhead)::text AS "marginAfterOverhead",
      COALESCE("overheadVersion", 0) AS "overheadVersion", packaging::text, handling::text, other::text, "overheadNote"
    FROM calculated ORDER BY "paidAt" DESC, "orderId" DESC
  `
  return { rows: rows.slice(0, PAGE_SIZE), page, hasMore: rows.length > PAGE_SIZE, orderId }
}
