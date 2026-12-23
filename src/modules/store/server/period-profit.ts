import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { STORE_PERIOD_OVERHEAD } from '@/modules/billing/domain/expense-category'
import { invoiceContributionCosts } from './order-report-costs'
import { settledStoreInvoices } from './sales-ledger-report'

export type StorePeriodProfit = {
  currency: string
  orders: number
  incompleteOrders: number
  orderMargin: string | null
  periodExpense: string
  profit: string | null
}

/** Expense and order data share the query snapshot and are grouped by their recorded currency. */
export function storePeriodProfit(since: Date, now: Date) {
  const from = Prisma.sql`(${since}::timestamptz AT TIME ZONE 'UTC')`
  const until = Prisma.sql`(${now}::timestamptz AT TIME ZONE 'UTC')`
  return db.$queryRaw<StorePeriodProfit[]>`
    WITH costs AS (${invoiceContributionCosts(settledStoreInvoices(since, now), now)}), orders AS (
      SELECT currency, CASE WHEN tax = 0 OR refund = 0 THEN
        gross - refund - tax - goods - shipping - fee - packaging - handling - other END AS margin
      FROM costs
    ), sales AS (
      SELECT currency, COUNT(*)::int AS orders, COUNT(*) FILTER (WHERE margin IS NULL)::int AS incomplete,
        SUM(margin) AS contribution
      FROM orders GROUP BY currency
    ), expenses AS (
      SELECT currency, SUM("amountMinor") AS amount
      FROM "Expense" WHERE category = ${STORE_PERIOD_OVERHEAD}
        AND "spentAt" BETWEEN ${from} AND ${until} AND "createdAt" <= ${until}
      GROUP BY currency
    )
    SELECT COALESCE(s.currency, e.currency) AS currency, COALESCE(s.orders, 0) AS orders,
      COALESCE(s.incomplete, 0) AS "incompleteOrders", COALESCE(e.amount, 0)::text AS "periodExpense",
      CASE WHEN COALESCE(s.incomplete, 0) = 0 THEN COALESCE(s.contribution, 0)::text END AS "orderMargin",
      CASE WHEN COALESCE(s.incomplete, 0) = 0 THEN (COALESCE(s.contribution, 0) - COALESCE(e.amount, 0))::text END AS profit
    FROM sales s FULL JOIN expenses e USING (currency)
    ORDER BY 1
  `
}
