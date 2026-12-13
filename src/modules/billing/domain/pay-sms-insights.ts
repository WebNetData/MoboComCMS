import { payOperationalAlertRules as rules } from './pay-reconciliation-day'

export type SmsStage = 'TEXT' | 'ACCOUNT' | 'DEBIT' | 'PAUSED' | 'QUOTE' | 'SOURCE' | 'EARLY' | 'LATE' |
  'REVIEW' | 'OTHER_PAYMENT' | 'POSTED' | 'PENDING' | 'UNKNOWN' | 'PURCHASE_TIME' | 'PURCHASE_LATE' | 'INVOICE_CLOSED' | 'RECEIPT_AMOUNT'

export type SmsInsights = {
  bank: string
  accountId: number
  autoEnabled: boolean
  deposits: number
  debits: number
  paused: number
  duplicates: number
  confirmed: number
  recent: number
  recentRejected: number
  alert: 'RECENT' | 'DAY' | null
}

// Same thresholds as the operations desk. Windows contain unique receipts only.
export function smsRejectionAlert(total: number, rejected: number, recent: number, recentRejected: number): SmsInsights['alert'] {
  const high = (count: number, failures: number) => count > 0 && failures >= rules.rejectionMinimum &&
    failures * 100 >= count * rules.rejectionPercent
  if (high(recent, recentRejected)) return 'RECENT'
  return high(total, rejected) ? 'DAY' : null
}
