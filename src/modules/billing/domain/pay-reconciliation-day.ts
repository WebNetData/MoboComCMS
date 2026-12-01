export type DailyBankKind = 'BANK_MATCHED' | 'SMS_MATCHED' | 'NO_EVIDENCE' | 'AMOUNT_MISMATCH' | 'UNLINKED_BANK' | 'UNLINKED_SMS' | 'BANK_ACTIVITY' | 'DATE_SHIFT' | 'BANK_ATTESTED'

export type DailyBankEntry = {
  id: string
  paymentId: string | null
  order: string | null
  invoice: string | null
  bank: string
  expected: string | null
  observed: string | null
  source: 'BANK' | 'SMS' | null
  reference: string
  at: string
  evidenceAt: string | null
}

export type DailyBankComparison = {
  day: string
  groups: Partial<Record<DailyBankKind, { count: number; expected: string; observed: string; entries: DailyBankEntry[] }>>
  fingerprint: string
}

export const discrepancyKinds = ['NO_EVIDENCE', 'AMOUNT_MISMATCH', 'UNLINKED_BANK', 'UNLINKED_SMS', 'DATE_SHIFT', 'BANK_ATTESTED'] as const
export type PayDiscrepancyKind = typeof discrepancyKinds[number]
export type PayDiscrepancyCaseView = {
  id: number
  kind: PayDiscrepancyKind
  sourceId: string
  day: string
  evidence: DailyBankEntry
  assigneeId: number
  dueDay: string
  status: 'OPEN' | 'RESOLVED'
  result: string
  version: number
  updatedAt: string
}
export type PayDiscrepancyQueue = {
  rows: PayDiscrepancyCaseView[]
  staff: { id: number; name: string }[]
  actorId: number
  fullAdmin: boolean
  today: string
  nextOffset: number | null
}

export type PayActionAlertKind = 'SMS_WAIT' | 'BOT_BLOCKED' | 'BOT_UNKNOWN'
export type PayActionAlert = { kind: PayActionAlertKind; id: string; order: string; merchant: string; since: string }

export const payOperationalAlertRules = {
  windowHours: 24,
  rejectionMinimum: 3,
  rejectionPercent: 50,
  reviewMinutes: 30,
  exampleLimit: 8,
} as const

type AlertGroup<T> = { total: number; items: T[] }
export type PayOperationalAlerts = {
  rejectedSources: AlertGroup<{
    sourceId: string; sourceLabel: string; bankAccountId: number
    received: number; rejected: number; lastRejectedAt: string
  }>
  unmatchedSms: AlertGroup<{
    noticeId: string; sourceId: string; sourceLabel: string; amountRial: string; receivedAt: string
  }>
  delayedReview: AlertGroup<{
    paymentId: string; order: string; merchant: string; since: string
    timeBasis: 'RECEIPT' | 'SMS' | 'REQUEST'; reason: string | null
  }>
}

export type PayActionAlerts = {
  asOf: string
  totals: Record<PayActionAlertKind, number>
  items: PayActionAlert[]
  operational: PayOperationalAlerts
}
