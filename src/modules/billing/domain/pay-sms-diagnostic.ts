export const paySmsDiagnosticStepIds = ['PAYLOAD', 'SOURCE', 'AMOUNT', 'ACCOUNT', 'MATCH', 'TIME', 'AUTHORITY'] as const

export type PaySmsDiagnosticStepId = typeof paySmsDiagnosticStepIds[number]
export type PaySmsDiagnosticStep = {
  id: PaySmsDiagnosticStepId
  status: 'PASS' | 'FAIL' | 'NOT_RUN' | 'UNKNOWN'
  basis?: 'EXPLICIT_ACCOUNT' | 'SOURCE_BOUND_ACCOUNT' | 'FIRST_RECEIPT' | 'SIMULATED_NOW'
}

/** Result of the authorized, read-only SMS Forwarder test. */
export type PaySmsDiagnosticResult = {
  stage: 'PAYLOAD' | 'SOURCE' | 'TEMPLATE' | 'ACCOUNT' | 'MATCH'
  code: string
  amountRial: string | null
  message?: string
  steps: PaySmsDiagnosticStep[]
  paymentId?: string
}
