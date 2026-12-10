export const PLATFORM_REFUND_WALLET_PREFIX = 'repo:platform-refund:'
export const platformRefundWalletKey = (licenseId: number) => `${PLATFORM_REFUND_WALLET_PREFIX}${licenseId}`

export type PlatformRefundReview = {
  receiptId: number
  licenseId: number
  userId: number
  ticketId: number
  amountToman: string
  state: 'ELIGIBLE' | 'REFUNDED' | 'REVIEW_REQUIRED'
  evidence: string
  refundWalletTxId: number | null
}
