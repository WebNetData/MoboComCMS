export type ReceivingReadinessCheck = {
  id: 'POLICY' | 'GATEWAY' | 'ACCOUNT' | 'SOURCE' | 'TERMINAL'
  status: 'PASS' | 'BLOCKED' | 'INFO' | 'NOT_RUN'
  message: string
  href: string
}
export type PayReceivingReadiness = {
  asOf: string
  selection: { gatewayId: number | null; terminalId: string | null; bankAccountId: number | null }
  gateways: { id: number; name: string; active: boolean }[]
  terminals: { id: string; name: string; merchantName: string }[]
  accounts: { id: number; bankName: string; cardLast4: string; active: boolean; dedicated: boolean }[]
  truncated: { gateways: boolean; terminals: boolean; accounts: boolean; sources: boolean }
  checks: ReceivingReadinessCheck[]
  outcome: { checkoutAvailable: boolean; automaticConfigured: boolean; manualFallback: boolean; message: string } | null
  sources: { id: string; label: string; active: boolean; verified: boolean; code: string; canEdit: boolean }[]
}
