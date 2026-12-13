import type { PayFeeTerms, PaySettings } from './pay'
import { PayError } from './pay'
import { integer, merchantFeeTerms, rial } from './pay-policy'

export function payFeeSnapshot(settings: PaySettings, merchant: Parameters<typeof merchantFeeTerms>[1]) {
  const terms = merchantFeeTerms(settings, merchant)
  return JSON.stringify({ feeBearer: terms.feeBearer, feeBps: terms.feeBps, flatFeeRial: terms.flatFeeRial, feeCapRial: terms.feeCapRial,
    customerFeeShareBps: terms.customerFeeShareBps ?? (terms.feeBearer === 'CUSTOMER' ? 10000 : 0) })
}

export function walletResolutionAmounts(received: string, snapshot: string, fullCredit = false) {
  const amount = rial(received)
  if (amount % 10n !== 0n) throw new PayError('مبلغ واقعی باید به تومان کامل باشد', 422)
  let terms: PayFeeTerms
  try { terms = JSON.parse(snapshot) } catch { throw new PayError('شرایط ذخیره‌شدهٔ کارمزد معتبر نیست', 409) }
  if (!terms || typeof terms !== 'object' || !['MERCHANT','CUSTOMER'].includes(terms.feeBearer)) throw new PayError('شرایط ذخیره‌شدهٔ کارمزد معتبر نیست', 409)
  const bps = integer(terms.feeBps, 0, 3000), share = integer(terms.customerFeeShareBps, 0, 10000)
  const flat = rial(terms.flatFeeRial, true), cap = rial(terms.feeCapRial, true)
  const calculated = (amount * BigInt(bps) + 9999n) / 10000n + flat
  const contractFee = cap > 0n && calculated > cap ? cap : calculated
  const customerContractFee = fullCredit ? 0n : contractFee * BigInt(share) / 10000n
  const roundingRial = (amount - customerContractFee) % 10n
  const feeRial = contractFee + roundingRial, customerFeeRial = customerContractFee + roundingRial
  const merchantCreditRial = amount - feeRial, customerCreditRial = amount - customerFeeRial
  if (merchantCreditRial <= 0n || customerCreditRial <= 0n) throw new PayError('کارمزد از مبلغ واقعی بیشتر است', 422)
  return { receivedRial: amount, feeRial, customerFeeRial, customerCreditRial, merchantCreditRial, roundingRial,
    feeBearer: customerFeeRial === 0n ? 'MERCHANT' : customerFeeRial === feeRial ? 'CUSTOMER' : 'SPLIT' }
}

export const walletResolutionModes = ['UNDERPAID_WALLET', 'SHORTFALL_WALLET', 'OVERPAID_WALLET', 'SERVICE_SURPLUS', 'FULL_WALLET'] as const
export type WalletResolutionMode = typeof walletResolutionModes[number]

/** Fee is computed once on gross; original service facts are never repriced. */
export function overpaymentAmounts(received: string, snapshot: string, mode: WalletResolutionMode,
  original: { amountMinor: bigint; totalMinor: bigint; feeMinor: bigint; netMinor: bigint }, adjustment: bigint) {
  const full = mode === 'FULL_WALLET'
  const base = walletResolutionAmounts(received, snapshot, full)
  if (full && (adjustment < 0n || base.receivedRial === original.totalMinor + adjustment))
    throw new PayError('این مبلغ با درخواست برابر است. از تأیید عادی استفاده کنید.', 422)
  if (full || mode === 'UNDERPAID_WALLET') return { ...base, serviceAmountRial: 0n, collectionAdjustmentRial: 0n,
    childTotalRial: base.receivedRial, childFeeRial: base.feeRial, childNetRial: base.merchantCreditRial }
  const shortfall = mode === 'SHORTFALL_WALLET'
  if (adjustment < 0n || (shortfall ? base.receivedRial < original.amountMinor || base.receivedRial >= original.totalMinor + adjustment : base.receivedRial <= original.totalMinor + adjustment))
    throw new PayError(shortfall ? 'مبلغ باید کمتر از جمع دقیق درخواست و دست‌کم برابر اصل سفارش باشد.' : 'مبلغ واقعی باید از جمع دقیق درخواست بیشتر باشد.', 422)
  const serviceAmountRial = mode === 'SERVICE_SURPLUS' ? original.amountMinor : 0n
  if (serviceAmountRial % 10n) throw new PayError('مبلغ سرویس ربات باید تومان کامل باشد.', 409)
  const contractCustomerFee = base.customerFeeRial - base.roundingRial
  const available = base.receivedRial - contractCustomerFee - adjustment - serviceAmountRial
  if (available <= 0n) throw new PayError('پس از کارمزد، مازادی برای کیف پول باقی نمی‌ماند.', 422)
  const roundingRial = available % 10n
  const feeRial = base.feeRial - base.roundingRial + adjustment + roundingRial
  const customerFeeRial = contractCustomerFee + adjustment + roundingRial
  const customerCreditRial = available - roundingRial, merchantCreditRial = base.receivedRial - feeRial
  const service = mode === 'SERVICE_SURPLUS'
  const childTotalRial = base.receivedRial - (service ? original.totalMinor : 0n)
  const childFeeRial = feeRial - (service ? original.feeMinor : 0n)
  const childNetRial = merchantCreditRial - (service ? original.netMinor : 0n)
  const childCustomerFee = childTotalRial - customerCreditRial
  if (customerCreditRial <= 0n || childNetRial <= 0n || childFeeRial < 0n || childCustomerFee < 0n || childCustomerFee > childFeeRial)
    throw new PayError('کارمزد ذخیره‌شدهٔ سفارش با تخصیص مازاد سازگار نیست؛ این تصمیم قابل ثبت نیست.', 409)
  return { ...base, serviceAmountRial, collectionAdjustmentRial: adjustment, feeRial, customerFeeRial, roundingRial,
    customerCreditRial, merchantCreditRial, childTotalRial, childFeeRial, childNetRial,
    feeBearer: childCustomerFee === 0n ? 'MERCHANT' : childCustomerFee === childFeeRial ? 'CUSTOMER' : 'SPLIT' }
}
