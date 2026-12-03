export type CustomerQueueState = 'QUEUED' | 'WAITING_CUSTOMER' | 'WAITING_REVIEW' | 'ON_HOLD' | 'IN_PROGRESS' | 'COMPLETED' | 'UNAVAILABLE'
export type QueueStartEstimate = { from: string; to: string; basis: 'RECENT_PAID_TO_START'; sampleBand: string } | { reason: 'NO_CURRENT_EXPERT' | 'INSUFFICIENT_HISTORY' | 'HISTORICAL_WINDOW_PASSED' | 'NOT_QUEUED' }
export type CustomerQueueSummary = { version: 1; asOf: string; state: CustomerQueueState; services: { lineId: number; name: string; rank: { from: number; to: number } | null; estimate: QueueStartEstimate }[]; approximate: true; truncated: boolean }

export function queueBand(ahead: number) {
  const first = Math.floor(Math.max(0, ahead) / 5) * 5 + 1
  return { from: first, to: first + 4 }
}
export function startEstimate(paidAt: Date, samples: number[], now: Date, currentExpert: boolean): QueueStartEstimate {
  if (!currentExpert) return { reason: 'NO_CURRENT_EXPERT' }
  const sorted = samples.filter(value => Number.isFinite(value) && value >= 60_000 && value <= 7 * 86400000).sort((a, b) => a - b)
  if (sorted.length < 8) return { reason: 'INSUFFICIENT_HISTORY' }
  const rounding = 5 * 60000
  const lower = Math.floor(sorted[Math.floor((sorted.length - 1) * .25)] / rounding) * rounding
  const upper = Math.max(lower + rounding, Math.ceil(sorted[Math.ceil((sorted.length - 1) * .75)] / rounding) * rounding)
  const until = paidAt.getTime() + upper
  if (until <= now.getTime()) return { reason: 'HISTORICAL_WINDOW_PASSED' }
  return { from: new Date(Math.max(now.getTime(), paidAt.getTime() + lower)).toISOString(), to: new Date(until).toISOString(), basis: 'RECENT_PAID_TO_START', sampleBand: sorted.length < 20 ? '8–19' : '20–40' }
}
