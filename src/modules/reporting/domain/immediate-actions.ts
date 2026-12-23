import type { OperationsAttention } from '@/modules/operations/domain/health'

export type ImmediateAction = OperationsAttention | {
  id: 'support-response' | 'store-delivery' | 'crm-overdue' | 'notification-failures'
  href: string
  tone: 'warning'
  count: number
}

export type ImmediateActions = { items: ImmediateAction[]; incomplete: boolean }
