export interface PaySettingsImpact {
  kind: 'bank' | 'terminal' | 'sms'
  subject: string
  accountLast4?: string
  current?: string | null
  next?: string | null
  version?: number
  terminalCount: number
  terminals: { id: string; name: string; active: boolean; merchant: { id: string; name: string } }[]
  openPayments: number
  payments: { id: string; externalId: string; invoice: { number: string } | null }[]
  openQuotes: number
  openReceipts: number
  activeSources?: number
  inPool?: boolean
  blocked: 'ARCHIVED' | 'OPEN_WORK' | 'DESTINATION' | null
  issue?: string | null
}
