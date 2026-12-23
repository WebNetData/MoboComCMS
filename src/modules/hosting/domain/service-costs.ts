export const serviceCostPeriods = ['all', '30', '90'] as const
export type ServiceCostPeriod = typeof serviceCostPeriods[number]
export type ServiceCostCategory = 'PURCHASE' | 'RENEWAL' | 'TRAFFIC' | 'UPGRADE' | 'ADD_ON'
export type ServiceCostInvoice = {
  number: string
  category: ServiceCostCategory
  issuedAt: string
  status: string
  currency: string
  billedMinor: string
  dueMinor: string
  returnedMinor: string
}

export type ServiceCostTotal = {
  currency: string
  paidInvoiceMinor: string
  usageMinor: string
  costMinor: string
  refundedMinor: string
  dueMinor: string
  billedHours: number
}

export type ServiceCostReport = {
  period: ServiceCostPeriod
  from: string | null
  checkedAt: string
  page: number
  pages: number
  invoiceCount: number
  invoices: ServiceCostInvoice[]
  totals: ServiceCostTotal[]
}
