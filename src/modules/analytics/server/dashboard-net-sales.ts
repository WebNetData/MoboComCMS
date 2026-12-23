import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { settledStoreInvoices } from '@/modules/store/server/sales-ledger-report'
import type {
  NetSalesComparison, NetSalesSource, performanceWindows,
} from '../domain/performance'

type Windows = ReturnType<typeof performanceWindows>['windows']
type SalesRow = { day: string; currency: string; source: NetSalesSource; netMinor: string }

export function dashboardNetSales(windows: Windows, reportAt: Date) {
  const intervals = windows.map(({ day, from, until }) => Prisma.sql`(
    ${day}::text, ${from}::timestamptz AT TIME ZONE 'UTC', ${until}::timestamptz AT TIME ZONE 'UTC'
  )`)
  return db.$queryRaw<SalesRow[]>`
    WITH periods(day, starts, ends) AS (VALUES ${Prisma.join(intervals)}),
    sales AS (${settledStoreInvoices(windows[2].from, reportAt)})
    SELECT periods.day, sales.currency,
      (CASE WHEN orders."saleSource" IN ('ONLINE', 'COUNTER') THEN orders."saleSource" ELSE 'OTHER' END) AS source,
      SUM(sales.gross - sales.refund)::text AS "netMinor"
    FROM sales
    JOIN periods ON sales."paidAt" >= periods.starts AND sales."paidAt" < periods.ends
    JOIN "Order" AS orders ON orders.id = sales."orderId"
    GROUP BY 1, 2, 3
  `
}

export function compareNetSales(rows: readonly SalesRow[], today: string, previous: string): NetSalesComparison[] {
  const currentRows = rows.filter(row => row.day === today)
  const priorRows = rows.filter(row => row.day === previous)
  const currencies = new Set([...currentRows, ...priorRows].map(row => row.currency))
  const sources: readonly NetSalesSource[] = ['ONLINE', 'COUNTER', 'OTHER']
  return [...currencies].sort().map(currency => {
    const net = (subset: readonly SalesRow[], source: NetSalesSource) =>
      BigInt(subset.find(row => row.currency === currency && row.source === source)?.netMinor ?? '0')
    const totals = sources.map(source => ({
      source, today: net(currentRows, source), previous: net(priorRows, source),
    }))
    const current = totals.reduce((sum, row) => sum + row.today, 0n)
    const prior = totals.reduce((sum, row) => sum + row.previous, 0n)
    return {
      currency, todayMinor: current.toString(), previousMinor: prior.toString(),
      changeMinor: (current - prior).toString(),
      declines: current < prior ? totals.filter(row => row.today < row.previous).map(row => ({
        source: row.source, todayMinor: row.today.toString(), previousMinor: row.previous.toString(),
        changeMinor: (row.today - row.previous).toString(),
      })) : [],
    }
  })
}
