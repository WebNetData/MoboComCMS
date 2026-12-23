export interface FinanceSnapshot {
  memberId: number
  asOf: string
}

export interface DashboardSales extends FinanceSnapshot {
  currencies: { currency: string; totalMinor: string; count: number }[]
}

export interface DashboardPayPayments extends FinanceSnapshot {
  pending: number
  underReview: number
  paidToday: number
}

export interface DashboardPaySettlements extends FinanceSnapshot {
  due: number
  scheduled: number
  approved: number
  paidRecordedToday: number
  rejectedToday: number
}
