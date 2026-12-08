import { purchaseView } from './assets'
import { isAutomaticTransfer } from '@/modules/billing/domain/auto-transfer'
import type { NextRequest } from 'next/server'
import { PayError, type PayCheckout } from '@/modules/billing/domain/pay'
import { paymentFeeShares } from '@/modules/billing/domain/pay-policy'
import { isModuleEnabled } from '@/extensions/server/modules'
import { globalAuthenticationDenied } from '@/modules/identity/server/authentication-restrictions'
import { payTransaction } from './context'
import { publicPayment } from './payments'
import { paySettings } from './settings'
import { payPayerVerified } from './payer'
import { payGatewayOptions } from './gateway-options'
import { storedPayOrder } from '@/modules/billing/domain/pay-order'
import { checkoutAccent } from '@/modules/billing/domain/pay-checkout-presentation'
import { currentCurrencyRate } from '@/modules/fx/server/fx'
import { usdtEquivalent } from '@/modules/billing/domain/pay-usdt-equivalent'

/** The public capability reveals a price summary; payment instructions require the scoped OTP ticket. */
export async function checkoutView(id: string, req?: NextRequest): Promise<PayCheckout> {
  return payTransaction(async tx => {
    if (!(await isModuleEnabled('mobocom-pay', tx))) throw new PayError('درگاه غیرفعال است', 404)
    const row = await publicPayment(tx, id), settings = await paySettings.read(tx)
 const collection = row.invoiceId ? await tx.payBaleCollection.findFirst({ where: { invoiceId: row.invoiceId }, orderBy: { createdAt: 'desc' }, select: { status: true, expiresAt: true } }) : null
 const heldReceipt = row.invoiceId ? await tx.paymentReceipt.findFirst({ where: { invoiceId: row.invoiceId, status: 'PENDING' }, select: { id: true } }) : null
 const underReview = row.status === 'PENDING' && (collection?.status === 'UNDER_REVIEW' || Boolean(heldReceipt))
 const expiresAt = collection?.status === 'PENDING' ? collection.expiresAt : row.expiresAt
 const expired = row.status === 'PENDING' && !underReview && expiresAt <= new Date()
    const user = await tx.user.findUnique({ where: { id: row.merchant.userId } })
    const accepting = row.status === 'PENDING' && !expired
    if (accepting && (row.merchant.status !== 'ACTIVE' || !row.terminal.active || user?.status !== 'ACTIVE' || await globalAuthenticationDenied(row.merchant.userId, new Date(), tx))) throw new PayError('دریافت این پایانه متوقف شده است', 409)
    if (accepting && !settings.incomingEnabled) throw new PayError('دریافت موقتاً متوقف است', 503)
    const verified = Boolean(req && !expired && (row.status !== 'CANCELLED' || row.walletOnlyResolved) && row.status !== 'EXPIRED' && await payPayerVerified(req, id, tx))
    const walletResolution = verified ? await tx.payWalletResolution.findUnique({ where: { originalPaymentId: id }, select: { resolutionMode: true, serviceAmountRial: true, receivedRial: true, customerCreditRial: true, delivery: { select: { status: true } } } }) : null
    const delivery = verified && row.status === 'PAID' ? await tx.payBotDelivery.findUnique({ where: { paymentId: id }, select: { status: true } }) : null
    const botCheckout = row.terminal.channelType === 'BOT' || Boolean(delivery)
    const invoice = row.invoice, gateway = invoice?.gateway
    const automatic = Boolean(collection || gateway && isAutomaticTransfer(gateway))
    const directReceipt = row.gatewayAttemptStatus === 'READY' && !invoice?.paymentUrl && !collection
    const manual = (!automatic || directReceipt) && (row.gatewayAttemptProvider === 'CARD_TRANSFER' || row.gatewayAttemptProvider === 'MANUAL')
    const bankRetired = verified && manual && gateway?.provider === 'CARD_TRANSFER' && Boolean(row.bankAccount?.archivedAt)
    const methods = verified && row.status === 'PENDING' && !underReview ? await payGatewayOptions(row, tx) : []
    const canResumeLocalStart = automatic && invoice?.status === 'UNPAID' && !invoice.providerTxnId && !invoice.paymentUrl &&
      ['STARTING', 'UNKNOWN'].includes(row.gatewayAttemptStatus) && methods.some(method => method.ref === row.gatewayAttemptRef)
    const receipt = verified && invoice ? await tx.paymentReceipt.findFirst({ where: { invoiceId: invoice.id }, orderBy: { id: 'desc' }, select: { id: true, status: true, adminNote: true, createdAt: true, trackingCode: true } }) : null
    return {
      ...(!row.purchaseTermsHash ? { usdt: usdtEquivalent(row.totalMinor, await currentCurrencyRate('USDT', tx), new Date(), settings.usdtRateMaxAgeMinutes) } : {}),
      canReportDifferentAmount: row.creditCurrency === 'IRR' && row.terminal.channelType === 'BOT',
      ...paymentFeeShares(row),
      purchase: purchaseView(row, verified),
      ...(row.orderDetails && { order: storedPayOrder(row.orderDetails) }),
      ...(verified && { tracking: { invoice: invoice?.number ?? null, reference: receipt?.trackingCode || row.transferReference, paidAt: row.paidAt?.toISOString() ?? null } }),
      id, merchantName: row.merchant.name, terminalName: row.terminal.name, externalId: row.externalId,
      ...(row.terminal.checkoutAccent || row.terminal.checkoutLabel ? {
        brand: { accent: checkoutAccent(row.terminal.checkoutAccent), label: row.terminal.checkoutLabel },
      } : {}),
      amountRial: row.amountMinor.toString(), totalRial: row.totalMinor.toString(), feeRial: row.feeMinor.toString(), feeBearer: row.feeBearer === 'CUSTOMER' ? 'CUSTOMER' : 'MERCHANT',
 status: underReview ? 'UNDER_REVIEW' : expired ? 'EXPIRED' : row.status as PayCheckout['status'], expiresAt: expiresAt.toISOString(), transferReference: verified ? row.transferReference : '',
      verification: { verified, phoneLast4: verified ? row.payerPhoneLast4 : '' },
      ...(row.walletOnlyResolved ? { walletOnlyResolved: true } : {}),
      ...(walletResolution ? { walletResolution: { resolutionMode: walletResolution.resolutionMode, serviceAmountRial: walletResolution.serviceAmountRial.toString(), receivedRial: walletResolution.receivedRial.toString(), customerCreditRial: walletResolution.customerCreditRial.toString(), status: walletResolution.delivery.status } } : {}),
      ...(delivery ? { botDelivery: { status: delivery.status } } : {}),
      returnUrl: !botCheckout && verified && row.status === 'PAID' ? row.terminal.returnUrl : '',
      gateways: methods,
      ...(bankRetired ? { bankRetired: true } : {}),
      selectedGateway: verified && invoice ? { gatewayRef: row.gatewayAttemptRef, provider: row.gatewayAttemptProvider, manual,
        status: canResumeLocalStart ? 'FAILED' : row.gatewayAttemptStatus, paymentUrl: row.status === 'PENDING' && row.gatewayAttemptStatus === 'READY' ? invoice.paymentUrl : '', instructions: bankRetired ? '' : gateway?.instructions || '' } : null,
      receipt: receipt ? { id: receipt.id, status: receipt.status, adminNote: receipt.adminNote, createdAt: receipt.createdAt.toISOString() } : null,
      bank: verified && row.status === 'PENDING' && manual && gateway?.provider === 'CARD_TRANSFER' && row.bankAccount?.active ? { title: row.bankAccount.bankName, bankName: row.bankAccount.bankName, holderName: row.bankAccount.holderName, cardNumber: row.bankAccount.cardNumber, iban: row.bankAccount.sheba } : null,
    }
  })
}
