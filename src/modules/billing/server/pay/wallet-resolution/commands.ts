import { randomBytes, randomUUID } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { PayError } from '@/modules/billing/domain/pay'
import { parseBotWalletCredit } from '@/modules/billing/domain/pay-bot-wallet'
import { createInvoiceForOrder, markInvoicePaid } from '@/modules/billing/server/billing'
import { payAudit, payContext, payTransaction, type PayActor } from '../context'
import { fingerprint } from '../payments'
import { assertReceivingCapacity } from '../receiving-limit'
import { prepareResolution, resolutionInput } from './prepare'

export function previewWalletResolution(actor: PayActor, value: Record<string, unknown>) {
  const input = resolutionInput(value)
  return payTransaction(async tx => (await prepareResolution(tx, actor, input)).preview)
}

export function confirmWalletResolution(actor: PayActor, value: Record<string, unknown>) {
  const input = resolutionInput(value)
  if (actor.machine || value.confirmed !== true || typeof value.previewHash !== 'string' || !/^[a-f0-9]{64}$/.test(value.previewHash)) throw new PayError('پیش‌نمایش و تأیید بررسی لازم است', 422)
  const { resolutionMode: _mode, ...legacyInput } = input
  const requestHash = fingerprint({ ...(input.resolutionMode === 'UNDERPAID_WALLET' ? legacyInput : input), actorId: actor.id, previewHash: value.previewHash, acceptCurrentFeePolicy: value.acceptCurrentFeePolicy === true })
  return payTransaction(async tx => {
    await payContext(actor, tx, 'mobocom-pay.manage')
    const prior = await tx.payWalletResolution.findUnique({ where: { receiptId: input.receiptId } })
    if (prior) {
      if (prior.requestHash !== requestHash) throw new PayError('این واریز با تصمیم دیگری ثبت شده است', 409)
      return { settlementPaymentId: prior.settlementPaymentId, deliveryId: prior.deliveryId, customerCreditRial: prior.customerCreditRial.toString() }
    }
    const initial = await tx.paymentReceipt.findUnique({ where: { id: input.receiptId }, select: { invoiceId: true } })
    if (!initial) throw new PayError('رسید پیدا نشد', 404)
    await tx.$queryRaw(Prisma.sql`SELECT id FROM "Invoice" WHERE id=${initial.invoiceId} FOR UPDATE`)
    const prepared = await prepareResolution(tx, actor, input)
    const { row, receipt, bot, integration, amounts, feePolicyJson, feePolicyOrigin, trackingCode, bankAccountId, userId, callbackUrl } = prepared
    if (prepared.preview.previewHash !== value.previewHash) throw new PayError('اطلاعات تغییر کرده است؛ پیش‌نمایش را دوباره بررسی کنید.', 409)
    if (feePolicyOrigin === 'CURRENT_REVIEW' && value.acceptCurrentFeePolicy !== true) throw new PayError('پذیرش صریح شرایط فعلی برای درخواست قدیمی لازم است.', 422)
    const service = input.resolutionMode === 'SERVICE_SURPLUS'
    const id = randomBytes(24).toString('base64url'), deliveryId = randomUUID(), now = new Date()
    const invoice = await createInvoiceForOrder({ userId: null, kind: 'PAY_COLLECTION', currency: 'IRR', subtotal: amounts.childTotalRial.toString(),
      createdBy: actor.id, idempotencyKey: 'pay-wallet-resolution:' + row.id, notes: 'واریز کمتر از سفارش؛ فقط شارژ کیف پول ربات' }, tx)
    await tx.payPayment.create({ data: {
      id, merchantId: row.merchantId, terminalId: row.terminalId, externalId: 'wallet-resolution.' + row.id,
      idempotencyKey: 'wallet-resolution:' + row.id, fingerprint: requestHash, replacesPaymentId: row.id,
      amountMinor: amounts.customerCreditRial, totalMinor: amounts.childTotalRial, feeMinor: amounts.childFeeRial, netMinor: amounts.childNetRial, feeBearer: amounts.feeBearer,
      feePolicyJson, creditCurrency: 'IRR', creditMinor: amounts.childNetRial, invoiceId: invoice.id,
      payerSessionHash: row.payerSessionHash, payerPhoneCiphertext: row.payerPhoneCiphertext, payerPhoneLast4: row.payerPhoneLast4,
      payerVerifiedAt: row.payerVerifiedAt, payerAccountId: row.payerAccountId,
      gatewayAttemptStatus: 'READY', gatewayAttemptProvider: 'MANUAL', gatewayAttemptRef: 'internal-wallet-resolution',
      createdAt: now, expiresAt: new Date(+now + 60_000),
    } })
    const walletPayload = JSON.stringify({ version: input.resolutionMode === 'UNDERPAID_WALLET' ? 1 : 2, actions: input.resolutionMode === 'UNDERPAID_WALLET' ? 'wallet_credit_v1' : 'wallet_credit_v2',
      ...(input.resolutionMode === 'UNDERPAID_WALLET' ? {} : { disposition: service ? 'SURPLUS' : 'ALL_WALLET' }), delivery_id: deliveryId, order_id: row.externalId, user_id: userId,
      requested_amount_rial: row.amountMinor.toString(), received_amount_rial: input.receivedRial, credit_amount_rial: amounts.customerCreditRial.toString(), currency: 'IRR' })
    parseBotWalletCredit(walletPayload)
    await tx.payBotDelivery.create({ data: { id: deliveryId, paymentId: id, integrationId: integration.id, configVersion: integration.version,
      callbackUrl, callbackTokenCiphertext: integration.callbackTokenCiphertext, ackPolicy: integration.ackPolicy, statusRecovery: true,
      deliveryAction: 'WALLET_ONLY', walletPayload, customerRefHash: fingerprint({ userId, type: 'balance_increase' }),
      customerContactCiphertext: bot.customerContactCiphertext, orderType: 'balance_increase' } })
    await tx.payWalletResolution.create({ data: { resolutionMode: input.resolutionMode, serviceAmountRial: amounts.serviceAmountRial, collectionAdjustmentRial: amounts.collectionAdjustmentRial, originalPaymentId: row.id, settlementPaymentId: id, receiptId: receipt.id, integrationId: integration.id,
      deliveryId, bankAccountId, receivedRial: amounts.receivedRial, feeRial: amounts.feeRial, customerFeeRial: amounts.customerFeeRial,
      customerCreditRial: amounts.customerCreditRial, merchantCreditRial: amounts.merchantCreditRial, roundingRial: amounts.roundingRial,
      feePolicyJson, feePolicyOrigin, requestHash, trackingCode, note: input.note, reviewedBy: actor.id } })
    const claims = [
      // Resolve the held receipt before voiding its invoice; the existing hold guard remains intact.
      await tx.paymentReceipt.updateMany({ where: { id: receipt.id, status: 'PENDING' }, data: { status: 'APPROVED', reviewedBy: actor.id, reviewedAt: now, trackingCode, adminNote: input.note } }),
      ...(!service ? [await tx.payPayment.updateMany({ where: { id: row.id, status: 'PENDING', walletTxId: null, walletOnlyResolved: false }, data: { status: 'CANCELLED', walletOnlyResolved: true } }),
      await tx.invoice.updateMany({ where: { id: initial.invoiceId, status: 'UNPAID' }, data: { status: 'VOID' } }),
      await tx.payBotDelivery.updateMany({ where: { id: bot.id, status: 'WAITING', version: bot.version }, data: { status: 'BLOCKED', lastCode: 'UNDERPAID_WALLET_ONLY', version: { increment: 1 } } })] : []),
    ]
    if (claims.some(claim => claim.count !== 1)) throw new PayError('پرداخت یا رسید هم‌زمان بررسی شده است', 409)
    const quotes = await tx.payBaleCollection.findMany({ where: { invoiceId: initial.invoiceId }, select: { id: true, status: true } })
    for (const quote of quotes) {
      if (quote.status === 'PAID') throw new PayError('واریز قبلاً تأیید شده است', 409)
      const claim = await tx.payBaleCollection.updateMany({ where: { id: quote.id, status: quote.status }, data: {
        ...(quote.status === 'UNDER_REVIEW' || quote.status === 'PENDING' ? { status: 'REVIEW' } : {}), activeInvoiceId: null, reviewReason: service ? 'SERVICE_SURPLUS_RESOLUTION' : 'WALLET_ONLY_RESOLUTION',
      } })
      if (claim.count !== 1) throw new PayError('درخواست خودکار هم‌زمان تغییر کرده است', 409)
    }
    // Replace the original reservation rather than counting both obligations.
    await assertReceivingCapacity(tx, row.merchant, 0n, now)
    if (service) {
      const original = await markInvoicePaid({ invoiceId: initial.invoiceId, provider: row.gatewayAttemptProvider, providerTxnId: trackingCode,
        amount: row.totalMinor.toString(), raw: { source: 'pay-overpayment-service', receiptId: receipt.id, by: actor.id } }, tx)
      if (!original.ok || original.alreadyPaid) throw new PayError('ثبت پرداخت اصلی انجام نشد', 409)
    }
    const settled = await markInvoicePaid({ invoiceId: invoice.id, provider: 'MANUAL', providerTxnId: trackingCode, amount: amounts.childTotalRial.toString(),
      raw: { source: 'pay-wallet-resolution', originalPaymentId: row.id, receiptId: receipt.id, by: actor.id } }, tx)
    if (!settled.ok || settled.alreadyPaid) throw new PayError('ثبت مالی شارژ کیف پول انجام نشد', 409)
    await payAudit(tx, actor, 'wallet-resolution.confirm', row.id, { settlementPaymentId: id, receiptId: receipt.id, receivedRial: input.receivedRial,
      customerCreditRial: amounts.customerCreditRial.toString(), merchantCreditRial: amounts.merchantCreditRial.toString(), feePolicyOrigin, deliveryId, selfReview: row.merchant.userId === actor.id })
    return { settlementPaymentId: id, deliveryId, customerCreditRial: amounts.customerCreditRial.toString() }
  })
}
