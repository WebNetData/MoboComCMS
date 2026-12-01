type Fact<Kind extends string> = { id: string; kind: Kind; at: string }

export type PayPaymentTimelineEvent =
  | Fact<'PAYMENT_CREATED'>
  | (Fact<'INVOICE_ISSUED'> & { number: string })
  | (Fact<'BANK_EVIDENCE'> & { source: string; relationship: 'MATCHED' | 'ATTESTED' | 'REVIEW' })
  | (Fact<'RECEIPT_SUBMITTED'> & { receiptId: number })
  | (Fact<'RECEIPT_REVIEWED'> & { receiptId: number; status: string })
  | (Fact<'DECISION'> & { action: string; decision: string | null })
  | (Fact<'PAYMENT_CONFIRMED'> & { method: 'AUTO' | 'MANUAL' | 'REVIEWED_NOTICE' | 'BANK' | null })
  | (Fact<'WALLET_CREDIT'> & { transactionId: number; amountMinor: string; currency: 'IRR' | 'USDT' })
  | (Fact<'BOT_EVENT'> & { action: PayTimelineBotAction; status: PayTimelineBotStatus | null; attempt: number | null; code: string | null; httpStatus: number | null })
  | (Fact<'WEBHOOK_ATTEMPT'> & { number: number; status: PayTimelineWebhookStatus | null; code: string | null; httpStatus: number | null })

export type PayTimelineBotAction = 'sending' | 'result' | 'interrupted' | 'blocked' | 'external-confirmation' | 'explicit-retry' | 'inspected' | 'queue-repair' | 'status-check-requested' | 'status-check-result'
export type PayTimelineBotStatus = 'WAITING' | 'QUEUED' | 'SENDING' | 'SENT' | 'UNKNOWN' | 'BLOCKED'
export type PayTimelineWebhookStatus = 'PENDING' | 'SENDING' | 'RETRY' | 'DELIVERED' | 'FAILED' | 'PAUSED' | 'STARTED' | 'UNKNOWN'

/** Current delivery is separate from the history of individual attempts. */
export interface PayPaymentDeliverySnapshot {
  wallet: 'POSTED' | 'UNVERIFIED' | null
  bot: { status: PayTimelineBotStatus | null; attempts: number; code: string | null } | null
  webhook: { status: PayTimelineWebhookStatus | null; attempts: number; code: string | null } | null
}
