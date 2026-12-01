import type { Prisma } from '@prisma/client'
import type { AdminPayFollowup } from '@/modules/billing/domain/pay'
import type {
  PayPaymentDeliverySnapshot, PayPaymentTimelineEvent, PayTimelineBotAction,
  PayTimelineBotStatus, PayTimelineWebhookStatus,
} from '@/modules/billing/domain/pay-payment-timeline'

const botActions = [
  'sending', 'result', 'interrupted', 'blocked', 'external-confirmation', 'explicit-retry',
  'inspected', 'queue-repair', 'status-check-requested', 'status-check-result',
] as const satisfies readonly PayTimelineBotAction[]
const botStatuses = ['WAITING', 'QUEUED', 'SENDING', 'SENT', 'UNKNOWN', 'BLOCKED'] as const satisfies readonly PayTimelineBotStatus[]
const webhookStatuses = ['PENDING', 'SENDING', 'RETRY', 'DELIVERED', 'FAILED', 'PAUSED', 'STARTED', 'UNKNOWN'] as const satisfies readonly PayTimelineWebhookStatus[]
const deliveryCodes = [
  'ACKNOWLEDGED', 'ACK_NOT_MATCHED', 'CONFIG_OR_AUTHORITY_CHANGED',
  'INTERRUPTED_AFTER_CLAIM', 'RESPONSE_UNKNOWN', 'NOT_SENT_RETRY', 'NOT_SENT_RETRY_EXHAUSTED',
  'OPERATOR_INSPECTED_INTERRUPTION', 'MERCHANT_CONFIRMED', 'EXPLICIT_RETRY', 'EXPLICIT_QUEUE_REPAIR',
  'ENDPOINT_INACTIVE', 'INTERRUPTED_UNKNOWN', 'HTTP_NOT_2XX', 'EXPLICIT_REDELIVERY',
  'STATUS_DELIVERY_CONFIRMED', 'STATUS_UNCONFIRMED', 'STATUS_RESPONSE_UNKNOWN', 'STATUS_AUTHORITY_CHANGED',
] as const
const botPrefix = 'mobocom-pay.bot.'

export const timelinePaymentFields = {
  createdAt: true, paidAt: true, creditMinor: true, creditCurrency: true,
  walletTx: { select: { id: true, createdAt: true, userId: true, amountMinor: true, currency: true, type: true, status: true, withdrawableDeltaMinor: true } },
  botDelivery: { select: { id: true, status: true, attempts: true, lastCode: true, httpStatus: true, confirmedAt: true, lastAttemptAt: true } },
  webhookDelivery: { select: {
    status: true, attempts: true, lastCode: true,
    history: { orderBy: { number: 'desc' }, take: 10, select: { id: true, number: true, status: true, code: true, httpStatus: true, startedAt: true, finishedAt: true } },
  } },
} as const satisfies Prisma.PayPaymentSelect

type Payment = Prisma.PayPaymentGetPayload<{ select: typeof timelinePaymentFields }> & {
  id: string; status: string; merchant: { userId: number }
  bankEvent: { id: string } | null
  invoice: { number: string; issuedAt: Date; baleCollections: { status: string; settlementMethod: string }[] } | null
}
type TimelineInput = Pick<AdminPayFollowup, 'receipts' | 'evidence' | 'decisions'>

function allowed<T extends string>(choices: readonly T[], value: unknown): T | null {
  return choices.find(choice => choice === value) ?? null
}
function metadata(value: string): Record<string, unknown> {
  try {
    const row: unknown = JSON.parse(value)
    if (row && typeof row === 'object' && !Array.isArray(row)) return row as Record<string, unknown>
  } catch { /* Older records can lack structured audit metadata. */ }
  return {}
}
function httpStatus(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 100 && value <= 599 ? value : null
}
function attemptNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null
}

async function botEvents(tx: Prisma.TransactionClient, paymentId: string, bot: NonNullable<Payment['botDelivery']>): Promise<PayPaymentTimelineEvent[]> {
  const audits = await tx.auditLog.findMany({
    where: { targetType: 'mobocom-pay', targetId: bot.id, action: { in: botActions.map(action => botPrefix + action) } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 12,
    select: { id: true, action: true, metadata: true, createdAt: true },
  })
  const items = audits.flatMap((audit): PayPaymentTimelineEvent[] => {
    const action = allowed(botActions, audit.action.slice(botPrefix.length))
    const stored = metadata(audit.metadata)
    if (!action || stored.paymentId !== paymentId) return []
    return [{
      id: 'bot-audit:' + audit.id, kind: 'BOT_EVENT', at: audit.createdAt.toISOString(), action,
      status: allowed(botStatuses, stored.status), code: allowed(deliveryCodes, stored.code),
      attempt: attemptNumber(stored.attempt), httpStatus: httpStatus(stored.httpStatus),
    }]
  })
  if (items.length) return items
  if (bot.status === 'SENT' && bot.confirmedAt) return [{
    id: 'bot-confirmed:' + bot.id, kind: 'BOT_EVENT', at: bot.confirmedAt.toISOString(), action: 'result',
    status: 'SENT', code: allowed(deliveryCodes, bot.lastCode), attempt: null, httpStatus: httpStatus(bot.httpStatus),
  }]
  if (!bot.lastAttemptAt) return []
  return [{
    id: 'bot-attempt:' + bot.id, kind: 'BOT_EVENT', at: bot.lastAttemptAt.toISOString(), action: 'sending',
    status: null, code: null, attempt: attemptNumber(bot.attempts), httpStatus: null,
  }]
}

/** Project only facts belonging to the caller's already authorized payment. */
export async function paymentTimeline(tx: Prisma.TransactionClient, row: Payment, { receipts, evidence, decisions }: TimelineInput) {
  const events: PayPaymentTimelineEvent[] = [{ id: 'payment:' + row.id, kind: 'PAYMENT_CREATED', at: row.createdAt.toISOString() }]
  const invoice = row.invoice
  if (invoice) events.push({ id: 'invoice:' + row.id, kind: 'INVOICE_ISSUED', at: invoice.issuedAt.toISOString(), number: invoice.number })
  for (const receipt of receipts.slice(0, 8)) {
    events.push({ id: 'receipt:' + receipt.id, kind: 'RECEIPT_SUBMITTED', at: receipt.submittedAt, receiptId: receipt.id })
    if (receipt.reviewedAt) events.push({
      id: 'receipt-review:' + receipt.id, kind: 'RECEIPT_REVIEWED', at: receipt.reviewedAt,
      receiptId: receipt.id, status: receipt.status,
    })
  }
  const bankEvidence = evidence.filter(item => item.relationship === 'MATCHED')
    .concat(evidence.filter(item => item.relationship !== 'MATCHED')).slice(0, 8)
  for (const item of bankEvidence) events.push({
    id: 'evidence:' + item.id, kind: 'BANK_EVIDENCE', at: item.receivedAt,
    source: item.source, relationship: item.relationship,
  })
  for (const decision of decisions.filter(item => ![
    'mobocom-pay.payment.create', 'mobocom-pay.payment.verified', 'mobocom-pay.receipt.submit', 'mobocom-pay.transfer.receipt',
  ].includes(item.action)).slice(0, 10)) events.push({
    id: 'decision:' + decision.id, kind: 'DECISION', at: decision.at,
    action: decision.action, decision: decision.decision,
  })
  const paidCollection = invoice?.baleCollections.find(collection => collection.status === 'PAID')
  if (row.status === 'PAID' && row.paidAt) {
    const method = allowed(['AUTO', 'MANUAL', 'REVIEWED_NOTICE'] as const, paidCollection?.settlementMethod)
    events.push({
      id: 'confirmed:' + row.id, kind: 'PAYMENT_CONFIRMED', at: row.paidAt.toISOString(),
      method: method ?? (row.bankEvent ? 'BANK' : null),
    })
  }
  const wallet = row.walletTx
  const currency = allowed(['IRR', 'USDT'] as const, wallet?.currency)
  if (wallet && currency && row.status === 'PAID' && wallet.userId === row.merchant.userId &&
      wallet.type === 'PAY_CREDIT' && wallet.status === 'DONE' && currency === row.creditCurrency &&
      wallet.amountMinor === row.creditMinor && wallet.withdrawableDeltaMinor === row.creditMinor) events.push({
    id: 'wallet:' + wallet.id, kind: 'WALLET_CREDIT', at: wallet.createdAt.toISOString(),
    transactionId: wallet.id, amountMinor: wallet.amountMinor.toString(), currency,
  })
  const bot = row.botDelivery, webhook = row.webhookDelivery
  const delivery: PayPaymentDeliverySnapshot = {
    wallet: row.status === 'PAID' ? events.some(event => event.kind === 'WALLET_CREDIT') ? 'POSTED' : 'UNVERIFIED' : null,
    bot: bot && { status: allowed(botStatuses, bot.status), attempts: bot.attempts, code: allowed(deliveryCodes, bot.lastCode) },
    webhook: webhook && { status: allowed(webhookStatuses, webhook.status), attempts: webhook.attempts, code: allowed(deliveryCodes, webhook.lastCode) },
  }
  if (bot) events.push(...await botEvents(tx, row.id, bot))
  for (const attempt of webhook?.history ?? []) events.push({
    id: 'webhook:' + attempt.id, kind: 'WEBHOOK_ATTEMPT', at: (attempt.finishedAt ?? attempt.startedAt).toISOString(),
    number: attempt.number, status: allowed(webhookStatuses, attempt.status),
    code: allowed(deliveryCodes, attempt.code), httpStatus: httpStatus(attempt.httpStatus),
  })
  return { timeline: events.sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id)), delivery }
}
