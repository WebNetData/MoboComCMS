import type { PurchaseInfo } from '@/modules/store/domain/purchase-info'
import type { PhysicalDispatchChoice } from '@/modules/shipping/domain/physical-dispatch-plan'
import type { ExpressTerms } from '@/modules/store/domain/express-service'
import type { StoreDepositPresentation } from '@/modules/store/domain/deposit-plan'

export type StoreCheckoutOption = 'DEPOSIT' | 'EXPRESS'

/** Same-process V1 presentation contract; secrets and persistence rows never cross it. */
export type StoreCheckoutReview = {
  version: 1
  fingerprint: string
  destination: string
  delivery: { date: string; slotLabel: string } | null
  lines: { accountLabel?: string; id: number; name: string; variantName: string; quantity: number; kind: string; inputs: { label: string; value: string }[]; purchaseInfo: PurchaseInfo }[]
  currency: string
  subtotal: number
  discount: number
  shipping: number
  total: number
  walletApplied: number
  amountDue: number
  gatewayLabel: string
  gatewayFeePercent: number
  collect: boolean
  storeOption?: StoreCheckoutOption
  express?: ExpressTerms & { canPay: boolean }
  deposit?: StoreDepositPresentation & { gatewayLabel: string; canPay: boolean }
  dispatch?: { choice: PhysicalDispatchChoice; combinedFee: number; readyFirstFee: number; groups: {
    lines: number[]; estimatedReadyOn: string | null; fee: number; eta: string
  }[] }
}
