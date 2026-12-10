import { latinDigits } from '@/shared/text/digits'

export const DELIVERY_ATTENTION_STAGES = ['PENDING', 'PROCESSING', 'PACKED', 'SHIPPED'] as const
export type DeliveryAttentionStage = typeof DELIVERY_ATTENTION_STAGES[number]
export type DeliveryAttentionFilter = { orderId?: number; stage?: DeliveryAttentionStage; owner?: 'mine' | 'unassigned'; page: number }

export function readDeliveryAttentionFilter(params: URLSearchParams): DeliveryAttentionFilter | null {
  const rawId = latinDigits((params.get('order') ?? '').trim())
  const orderId = rawId ? Number(rawId) : undefined
  const stage = params.get('stage') || undefined
  const validStage = DELIVERY_ATTENTION_STAGES.find(value => value === stage)
  const owner = params.get('owner') || undefined
  const page = Number(params.get('page') ?? 1)
  if ((rawId && (!/^\d{1,10}$/.test(rawId) || !orderId || orderId > 2_147_483_647)) ||
    (stage && !validStage) || (owner !== undefined && owner !== 'mine' && owner !== 'unassigned') ||
    !Number.isSafeInteger(page) || page < 1 || page > 1000) return null
  return { orderId, stage: validStage, owner, page }
}
