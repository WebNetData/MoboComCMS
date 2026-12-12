import type { PayBaleCollection, PayBaleNotice } from '@prisma/client'

type PaymentWindow = Pick<PayBaleCollection, 'status' | 'createdAt' | 'acceptedAt' | 'validFrom' | 'expiresAt'>
type ReceiptTimes = Pick<PayBaleNotice, 'receivedAt' | 'sourceSentAt'>

/** Payment eligibility uses authenticated receipt metadata from the source and server. */
export function smsPaymentWindow(row: PaymentWindow, { receivedAt, sourceSentAt }: ReceiptTimes) {
  if (!row.acceptedAt || receivedAt < row.createdAt || receivedAt < row.acceptedAt || receivedAt < row.validFrom ||
      sourceSentAt < row.acceptedAt || sourceSentAt < row.validFrom) return 'NOTICE_BEFORE_PAYMENT_WINDOW'
  if (row.status === 'EXPIRED' || receivedAt >= row.expiresAt || sourceSentAt >= row.expiresAt) return 'LATE_TRANSFER'
  return null
}
