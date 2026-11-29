export const HOSTING_ATTENTION = ['DUE', 'RENEWAL_FAILED', 'PROVISIONING'] as const
export type HostingAttentionKind = (typeof HOSTING_ATTENTION)[number]

export type HostingAttentionReason =
  | 'DUE_SOON' | 'OVERDUE'
  | 'WALLET_RENEWAL_FAILED' | 'PAID_RENEWAL_FAILED'
  | 'PROVISIONING_FAILED' | 'PROVISIONING_BLOCKED' | 'PROVISIONING_UNCERTAIN'
  | 'PROVISIONING_QUEUED' | 'PROVISIONING_RUNNING' | 'MANUAL_DELIVERY' | 'AWAITING_PROVISIONING'

export type HostingAttentionItem = {
  id: number
  label: string
  hostname: string
  reason: HostingAttentionReason
  dueAt: string | null
  issueAt: string
  lastAction: { kind: string; status: string; at: string } | null
}

export type HostingAttentionPage = {
  kind: HostingAttentionKind
  checkedAt: string
  page: number
  pages: number
  counts: Record<HostingAttentionKind, number>
  items: HostingAttentionItem[]
}
