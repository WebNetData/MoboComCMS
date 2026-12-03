import { bpsAmount } from '@/shared/money'
import { readPurchaseInfo } from '@/modules/store/domain/purchase-info'

export type StoreDepositQuote = {
  bps: number
  currency: string
  totalMinor: bigint
  depositMinor: bigint
  balanceMinor: bigint
}

export type StoreDepositPresentation = {
  bps: number
  currency: string
  depositMinor: string
  balanceMinor: string
}

export type StoreDepositView = Omit<StoreDepositPresentation, 'bps'> & {
  totalMinor: string
  status: 'AWAITING_BALANCE' | 'PAID' | 'CLOSED'
  invoiceNumber: string
  availableUntil: string | null
}

export const STORE_DEPOSIT_MIN_BPS = 100
export const STORE_DEPOSIT_MAX_BPS = 9_900

export function validStoreDepositBps(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) &&
    (value === 0 || (value >= STORE_DEPOSIT_MIN_BPS && value <= STORE_DEPOSIT_MAX_BPS))
}

export function quoteStoreDeposit(totalMinor: bigint, currency: string, bps: number): StoreDepositQuote | null {
  if (!validStoreDepositBps(bps) || bps === 0 || totalMinor < 2n) return null
  const depositMinor = bpsAmount(totalMinor, bps)
  const balanceMinor = totalMinor - depositMinor
  return depositMinor > 0n && balanceMinor > 0n ? { bps, currency, totalMinor, depositMinor, balanceMinor } : null
}

export function storeDepositPresentation(quote: StoreDepositQuote): StoreDepositPresentation {
  return {
    bps: quote.bps,
    currency: quote.currency,
    depositMinor: quote.depositMinor.toString(),
    balanceMinor: quote.balanceMinor.toString(),
  }
}

/** Applies to the live product as well as admin inputs. */
export function storeDepositProductEligible(product: {
  kind: string
  digitalMode: string
  stock: number
  pricingMode: string
  openAmount: boolean
  purchaseInfo: unknown
  sellerId: number | null
  hasVariants: boolean
}) {
  return product.sellerId === null && product.kind === 'VIRTUAL' && product.digitalMode === 'MANUAL' &&
    product.pricingMode === 'FIXED' && product.stock === -1 && !product.openAmount && !product.hasVariants &&
    !readPurchaseInfo(product.purchaseInfo).preorder
}
