import { lastDays } from '@/shared/time/day'

export const PAGEVIEW_HOUR_DIMENSION = 'pageview-hour'
const hourMs = 3_600_000
const tehranTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tehran', hour: '2-digit', hourCycle: 'h23' })
export const tehranHour = (date: Date) => tehranTime.format(date)

export function performanceWindows(now: Date) {
  const days = lastDays(8, now)
  const elapsedHours = Number(tehranHour(now))
  const windowFor = (day: string) => {
    const from = new Date(`${day}T00:00:00+03:30`)
    return { day, from, until: new Date(from.getTime() + elapsedHours * hourMs) }
  }
  const windows = [windowFor(days[7]), windowFor(days[6]), windowFor(days[0])] as const
  return { elapsedHours, windows }
}

export function coveredPageviews(total: number | undefined, hours: readonly { value: string; count: number }[], elapsedHours: number) {
  if (total === undefined || elapsedHours === 0 || hours.some(row => !/^(0[0-9]|1[0-9]|2[0-3])$/.test(row.value))) return null
  if (hours.reduce((sum, row) => sum + row.count, 0) !== total) return null
  return hours.reduce((sum, row) => sum + (Number(row.value) < elapsedHours ? row.count : 0), 0)
}

export type PerformancePeriod = {
  day: string
  pageviews: number | null
  paidInvoices: number | null
}

export type PerformanceComparison = 'yesterday' | 'lastWeek'
export type InvoiceChannel = 'onlineBilling' | 'counter' | 'walletTopup' | 'payCollection' | 'other'
export type NetSalesSource = 'ONLINE' | 'COUNTER' | 'OTHER'
type NetSalesAmounts = { todayMinor: string; previousMinor: string; changeMinor: string }
export type NetSalesComparison = NetSalesAmounts & {
  currency: string
  declines: (NetSalesAmounts & { source: NetSalesSource })[]
}
export type PerformanceDecline<Key> = { key: Key; today: number; previous: number }
export type PerformanceBreakdown = {
  pageviewHours: PerformanceDecline<number>[] | null
  invoiceChannels: PerformanceDecline<InvoiceChannel>[]
  netStoreSales?: NetSalesComparison[]
}

export type DashboardPerformance = {
  elapsedHours: number
  today: PerformancePeriod
  yesterday: PerformancePeriod
  lastWeek: PerformancePeriod
  breakdowns: Record<PerformanceComparison, PerformanceBreakdown>
}

export type DashboardPerformanceResponse = DashboardPerformance & { memberId: number }
