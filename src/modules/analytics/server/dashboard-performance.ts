import { db } from '@/platform/database/prisma'
import { compareNetSales, dashboardNetSales } from './dashboard-net-sales'
import {
  coveredPageviews, PAGEVIEW_HOUR_DIMENSION, performanceWindows,
  type DashboardPerformance, type InvoiceChannel, type PerformanceDecline,
} from '../domain/performance'

function invoiceChannel(kind: string, saleSource: string): InvoiceChannel {
  if (kind === 'WALLET_TOPUP') return 'walletTopup'
  if (kind === 'PAY_COLLECTION') return 'payCollection'
  if (kind === 'BILLING' && saleSource === 'COUNTER') return 'counter'
  if (kind === 'BILLING' && saleSource === 'ONLINE') return 'onlineBilling'
  return 'other'
}

function invoiceCounts(rows: { kind: string; saleSource: string; _count: { _all: number } }[]) {
  const counts = new Map<InvoiceChannel, number>()
  for (const row of rows) {
    const key = invoiceChannel(row.kind, row.saleSource)
    counts.set(key, (counts.get(key) ?? 0) + row._count._all)
  }
  return counts
}

function largestDeclines<Key>(today: ReadonlyMap<Key, number>, previous: ReadonlyMap<Key, number>): PerformanceDecline<Key>[] {
  return Array.from(previous, ([key, count]) => ({ key, today: today.get(key) ?? 0, previous: count }))
    .filter(row => row.today < row.previous)
    .sort((a, b) => (b.previous - b.today) - (a.previous - a.today) || String(a.key).localeCompare(String(b.key), 'en', { numeric: true }))
    .slice(0, 3)
}

export async function dashboardPerformance(now = new Date(), includeNetStoreSales = false): Promise<DashboardPerformance> {
  const { elapsedHours, windows } = performanceWindows(now)
  const [today, yesterday, lastWeek] = windows
  if (!elapsedHours) {
    const empty = (day: string) => ({ day, pageviews: null, paidInvoices: null })
    const breakdown = { pageviewHours: null, invoiceChannels: [] }
    return {
      elapsedHours, today: empty(today.day), yesterday: empty(yesterday.day), lastWeek: empty(lastWeek.day),
      breakdowns: { yesterday: breakdown, lastWeek: breakdown },
    }
  }

  const days = windows.map(window => window.day)
  const invoiceGroups = ({ from, until }: typeof today) =>
    db.invoice.groupBy({
      by: ['kind', 'saleSource'], where: { status: 'PAID', paidAt: { gte: from, lt: until } }, _count: { _all: true },
    })
  const queries = [
    db.analyticsDaily.findMany({ where: { day: { in: days }, path: '*' }, select: { day: true, views: true } }),
    db.analyticsDimension.findMany({
      where: { day: { in: days }, dim: PAGEVIEW_HOUR_DIMENSION },
      select: { day: true, value: true, count: true },
    }),
    invoiceGroups(today),
    invoiceGroups(yesterday),
    invoiceGroups(lastWeek),
  ] as const
  const options = { isolationLevel: 'Serializable' } as const
  const [totals, hours, salesToday, salesYesterday, salesLastWeek, netSales] = includeNetStoreSales
    ? await db.$transaction([...queries, dashboardNetSales(windows, now)], options)
    : await db.$transaction([...queries], options)

  const period = (day: string, rows: typeof salesToday) => {
    const dayHours = hours.filter(row => row.day === day)
    const pageviews = coveredPageviews(totals.find(row => row.day === day)?.views, dayHours, elapsedHours)
    return {
      summary: { day, pageviews, paidInvoices: rows.reduce((sum, row) => sum + row._count._all, 0) },
      hours: new Map(dayHours.filter(row => Number(row.value) < elapsedHours).map(row => [Number(row.value), row.count])),
      invoices: invoiceCounts(rows),
    }
  }
  const current = period(today.day, salesToday)
  const previousDay = period(yesterday.day, salesYesterday)
  const previousWeek = period(lastWeek.day, salesLastWeek)
  const compare = (prior: typeof current): DashboardPerformance['breakdowns']['yesterday'] => {
    const pageviews = current.summary.pageviews
    const priorViews = prior.summary.pageviews
    return {
      pageviewHours: pageviews === null || priorViews === null ? null
        : pageviews < priorViews ? largestDeclines(current.hours, prior.hours) : [],
      invoiceChannels: current.summary.paidInvoices < prior.summary.paidInvoices
        ? largestDeclines(current.invoices, prior.invoices) : [],
      ...(netSales ? { netStoreSales: compareNetSales(netSales, today.day, prior.summary.day) } : {}),
    }
  }
  return {
    elapsedHours,
    today: current.summary,
    yesterday: previousDay.summary,
    lastWeek: previousWeek.summary,
    breakdowns: { yesterday: compare(previousDay), lastWeek: compare(previousWeek) },
  }
}
