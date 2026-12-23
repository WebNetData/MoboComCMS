import type { SmsConnection } from './pay-sms-heartbeat'
import type { SmsInsights, SmsStage } from './pay-sms-insights'
/** Same-process Admin contract. Amounts are integer Rial strings; never client money decisions. */
export type TransferMonitor = {
  asOf: string
  windowHours: number
  merchantHealth: { automatic: number; reviewed: number; botUndelivered: number; reviewReasons: { code: string; count: number }[] }
  receiptBacklog: { count: number; olderThanMinutes: number; oldestAt: string | null }
  sources: TransferSourceHealth[]
  cardHealth?: { accounts: TransferCardHealth[]; truncated: boolean }
  sourcesTruncated?: boolean
  totals: { received: number; paid: number; awaitingReview: number; overdue: number; oldestReviewAt: string | null; p50ConfirmationMs: number | null; p95ConfirmationMs: number | null }
  pools: { principalRial: string; capacity: number; occupied: number; remaining: number; state: 'AVAILABLE' | 'LOW' | 'EXHAUSTED' }[]
}
export type TransferCardHealth = {
  id: number
  bankName: string
  cardLast4: string
  rotationPaused: boolean
  state: 'SMS_OFF' | 'NO_READY_SOURCE' | 'HEARTBEAT_STALE' | 'CHECK_SMS' | 'RECENT_MESSAGE' | 'UNOBSERVED'
}

export function transferCardState(
  smsEnabled: boolean,
  sources: Pick<TransferSourceHealth, 'ready' | 'health' | 'connection'>[],
  complete: boolean,
): TransferCardHealth['state'] {
  if (!smsEnabled) return 'SMS_OFF'
  const ready = sources.filter(source => source.ready)
  if (complete && !ready.length) return 'NO_READY_SOURCE'
  if (ready.some(source => source.health === 'RECENT_VALID' && source.connection.state !== 'STALE')) return 'RECENT_MESSAGE'
  if (complete && ready.length && ready.every(source => source.connection.state === 'STALE')) return 'HEARTBEAT_STALE'
  if (ready.some(source => source.health === 'REJECTIONS' || source.health === 'SILENT_BACKLOG')) return 'CHECK_SMS'
  return 'UNOBSERVED'
}
export type TransferSourceHealth = {
  insights?: SmsInsights
  id: string; label: string; type: 'SMS' | 'BALE'; ready: boolean; observed: boolean
  lastReceivedAt: string | null; lastValidAt: string | null
  lastOutcome: 'VALID' | 'REJECTED' | 'OTHER' | null
  notices: number; rejected: number; p95DeliveryMs: number | null
  health: 'NOT_READY' | 'RECENT_VALID' | 'REJECTIONS' | 'SILENT_BACKLOG' | 'UNKNOWN'
  reasons: { code: string; count: number }[]
  recentMessages: TransferSmsMessage[]
  connection: SmsConnection
  affected: number
}
/** Read-only snapshot of saved evidence; never a payment decision or replay of the intake response. */
export type TransferSmsMessage = {
  stage?: SmsStage
  paidAt?: string | null
  id: string; receivedAt: string; amountRial: string | null; code: string
  outcome: 'REJECTED' | 'DEBIT' | 'NO_QUOTE' | 'AUTO_PAID' | 'PAID_ELSEWHERE' | 'REVIEW' | 'PENDING' | 'UNRESOLVED'
  invoiceNumber: string | null
  invalidCodePoints: string[]
}
export type TransferReviewState = 'OPEN' | 'DISMISSED' | 'CONFIRMED'
export type TransferSuggestion = { id: string; invoiceNumber: string; amountRial: string; deltaRial: string; acceptedAt: string | null; receiptStatus: string | null; paid: boolean; settlementMethod: string }
export type TransferDifference = 'UNASSIGNED' | 'EXACT' | 'UNDER' | 'OVER'
export function transferDifference(actual: bigint, expected: bigint | null): TransferDifference {
  return expected === null ? 'UNASSIGNED' : actual === expected ? 'EXACT' : actual < expected ? 'UNDER' : 'OVER'
}
export type TransferReviewDetail = {
  suggestions?: TransferSuggestion[]
  notice: { id: string; source: string; amountRial: string; receivedAt: string; sourceSentAt: string; timeBasis?: 'SERVER_RECEIPT' | 'PHONE_RECEIPT' | 'SOURCE_MESSAGE'; candidate?: boolean } | null
  version: number
  status: TransferReviewState
  difference: TransferDifference
  deltaRial: string | null
  collection: null | { id: string; invoiceNumber: string; status: string; invoiceStatus: string; totalRial: string; principalRial: string; expiresAt: string; reason: string; receipt: null | { id: number; status: string; amountRial: string; imageUrl: string | null; note: string } }
  canConfirm: boolean
  canReviewReceipt: boolean
  canRejectReceipt: boolean
  requiresTrackingCode: boolean
  history: { id: number; actorId: number; action: string; note: string; createdAt: string }[]
}
export type TransferReviewQueue = {
  page: number; pages: number; total: number
  receiptsPage: number; receiptsPages: number; receiptsTotal: number
  items: { id: string; source: string; amountRial: string; receivedAt: string; invoiceNumber: string | null; status: TransferReviewState; reason: string }[]
  receipts: { id: string; invoiceNumber: string; status: string; reason: string; receiptId: number | null; createdAt: string; totalRial: string; stage: TransferQueueStage }[]
  smsSource?: { id: string; label: string }
}

export type TransferQueueStage = 'WAITING_RECEIPT' | 'WAITING_SMS' | 'REVIEW'
