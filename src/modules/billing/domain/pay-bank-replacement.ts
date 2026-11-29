export type BankReplacementPlan = {
  from: number
  to: number
  fingerprint: string
  blocking: string[]
  warnings: string[]
  poolChanges: boolean
  openPayments: number
  pendingReceipts: number
  terminals: { id: string; name: string; merchant: string; active: boolean }[]
  gateways: { id: number; name: string; pinned: boolean }[]
  smsReady: boolean
}

export type BankReplacementScheduleView = {
  id: string; from: number; to: number; runAt: string; status: string; reason: string
}
