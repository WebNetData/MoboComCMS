import type { PurchaseInfo } from '@/modules/store/domain/purchase-info'
import type { PhysicalDispatchChoice } from '@/modules/shipping/domain/physical-dispatch-plan'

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
  dispatch?: { choice: PhysicalDispatchChoice; combinedFee: number; readyFirstFee: number; groups: {
    lines: number[]; estimatedReadyOn: string | null; fee: number; eta: string
  }[] }
}
