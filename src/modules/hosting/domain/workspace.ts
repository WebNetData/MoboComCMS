export type CloudFinancialRow = { orderId: number; orderStatus: string; number: string; status: string; title: string; totalMinor: string; currency: string; issuedAt: string; paidAt: string | null; dueAt: string | null }
export type CloudFinancialPage = { items: CloudFinancialRow[]; nextCursor: number | null; hasMore: boolean }
export type CloudActivity = { id: string; label: string; kind: string; status: string; at: string; href: string }
export const renewalWalletReasonLabels = { balance: 'موجودی کیف پول کافی نبود.', payment: 'پرداخت از کیف پول تکمیل نشد.' } as const
export type RenewalWalletFailure = { at: string; reason: keyof typeof renewalWalletReasonLabels }
export type RenewalInvoice = { number: string; status: 'UNPAID' | 'PAID'; amountMinor: string; currency: string }
export type CloudServiceRenewal = {
  id: number; label: string; dueAt: string; overdue: boolean; status: string
  renewable: boolean; amountMinor: string; currency: string; invoice: RenewalInvoice | null; walletFailedAt: string | null; walletFailure?: RenewalWalletFailure | null
}
export type HostingRenewalHistory = {
  invoices: {
    id: number; number: string | null; status: string; amountMinor: string; currency: string
    dueAt: string | null; at: string; method: 'wallet' | 'manual'
    delivery: 'applied' | 'refunded' | 'processing' | 'failed' | 'pending' | null; attempts: number | null
  }[]
  walletFailures: (RenewalWalletFailure & { id: number; dueAt: string })[]
}
export type CloudWorkspaceOverview = {
  recentInvoices: CloudFinancialRow[]
  financialHasMore: boolean
  activity: CloudActivity[]
  renewals: CloudServiceRenewal[]
  renewalsTotal: number
}
