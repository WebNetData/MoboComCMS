export const DNS_RECORD_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT'] as const
export type DnsRecordType = typeof DNS_RECORD_TYPES[number]
export const DNS_RECORD_ACTION = 'DNS_RECORD'
export const DNS_RECORD_OPERATIONS = { add: 'افزودن', replace: 'اصلاح', remove: 'حذف' } as const
export type DnsRecordOperation = keyof typeof DNS_RECORD_OPERATIONS

export type DnsValue = { value: string; priority?: number }
export type DnsRecordChange = {
  operation: DnsRecordOperation
  type: DnsRecordType
  label: string
  expected: DnsValue | null
  proposed: (DnsValue & { ttl: number }) | null
}
export type DnsRecordEvidence = { source: 'JOKER'; checkedAt: string }
export type DnsRecordRequest = { id: number; change: DnsRecordChange; createdAt: Date | string; reviewNote?: string; evidence?: DnsRecordEvidence }
export type DnsRecordObservation = { status: 'matches' | 'differs' | 'unavailable' }
export const JOKER_DNS_NAMESERVERS = ['a.ns.joker.com', 'b.ns.joker.com', 'c.ns.joker.com'] as const

export function describeDnsChange(change: DnsRecordChange) {
  return `${DNS_RECORD_OPERATIONS[change.operation]} رکورد ${change.type} در ${change.label}`
}
