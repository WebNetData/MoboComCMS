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

export type PayActionAlertKind = 'SMS_WAIT' | 'BOT_BLOCKED' | 'BOT_UNKNOWN'
export type PayActionAlert = { kind: PayActionAlertKind; id: string; order: string; merchant: string; since: string }
export type PayActionAlerts = { asOf: string; totals: Record<PayActionAlertKind, number>; items: PayActionAlert[] }
