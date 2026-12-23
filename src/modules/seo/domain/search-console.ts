export type SearchConsoleMetrics = {
  clicks: number
  impressions: number
  ctr: number
  position: number
}

export type SearchConsoleReport = {
  status: 'ready'
  property: string
  startDate: string
  endDate: string
  totals: SearchConsoleMetrics | null
  days: (SearchConsoleMetrics & { date: string })[]
}

export type SearchConsoleResult = SearchConsoleReport | {
  status: 'not-configured' | 'invalid-config' | 'access-denied' | 'rate-limited' | 'unavailable'
}
