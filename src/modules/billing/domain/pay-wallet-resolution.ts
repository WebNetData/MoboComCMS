import type { PayFeeTerms, PaySettings } from './pay'
import { PayError } from './pay'
import { integer, merchantFeeTerms, rial } from './pay-policy'

export function payFeeSnapshot(settings: PaySettings, merchant: Parameters<typeof merchantFeeTerms>[1]) {
  const terms = merchantFeeTerms(settings, merchant)
  return JSON.stringify({ feeBearer: terms.feeBearer, feeBps: terms.feeBps, flatFeeRial: terms.flatFeeRial, feeCapRial: terms.feeCapRial,
    customerFeeShareBps: terms.customerFeeShareBps ?? (terms.feeBearer === 'CUSTOMER' ? 10000 : 0) })
}

export function walletResolutionAmounts(received: string, snapshot: string) {
  const amount = rial(received)
  if (amount % 10n !== 0n) throw new PayError('مبلغ واقعی باید به تومان کامل باشد', 422)
  let terms: PayFeeTerms
  try { terms = JSON.parse(snapshot) } catch { throw new PayError('شرایط ذخیره‌شدهٔ کارمزد معتبر نیست', 409) }
  if (!terms || typeof terms !== 'object' || !['MERCHANT','CUSTOMER'].includes(terms.feeBearer)) throw new PayError('شرایط ذخیره‌شدهٔ کارمزد معتبر نیست', 409)
  const bps = integer(terms.feeBps, 0, 3000), share = integer(terms.customerFeeShareBps, 0, 10000)
  const flat = rial(terms.flatFeeRial, true), cap = rial(terms.feeCapRial, true)
  const calculated = (amount * BigInt(bps) + 9999n) / 10000n + flat
  const contractFee = cap > 0n && calculated > cap ? cap : calculated
  const customerContractFee = contractFee * BigInt(share) / 10000n
  const roundingRial = (amount - customerContractFee) % 10n
  const feeRial = contractFee + roundingRial, customerFeeRial = customerContractFee + roundingRial
  const merchantCreditRial = amount - feeRial, customerCreditRial = amount - customerFeeRial
  if (merchantCreditRial <= 0n || customerCreditRial <= 0n) throw new PayError('کارمزد از مبلغ واقعی بیشتر است', 422)
  return { receivedRial: amount, feeRial, customerFeeRial, customerCreditRial, merchantCreditRial, roundingRial,
    feeBearer: customerFeeRial === 0n ? 'MERCHANT' : customerFeeRial === feeRial ? 'CUSTOMER' : 'SPLIT' }
}
