import type { NextRequest } from 'next/server'
import { markInvoicePaid, publishInvoiceSettlement } from '@/modules/billing/server/billing'
import { moveWallet } from '@/modules/wallet/server/wallet'
import { legacyNumber, minorToDecimal } from '@/shared/money'
import { alternativeCharge, alternativeSettlement } from './alternative-state'
import { readOrderServices } from './read'
import { db, identifier, revision, serviceAudit, source, StoreError, type ServiceActor } from './shared'

/** The buyer settles the existing supplemental invoice with one explicit wallet debit. */
export async function payAlternativeDifference(req: NextRequest, actor: ServiceActor, orderId: number, input: Record<string, unknown>) {
  const id = identifier(input.alternativeId)
  const version = revision(input.version)
  const settledInvoice = await db.$transaction(async tx => {
    await source(tx, orderId, actor, false)
    const option = await tx.storeOrderAlternative.findFirst({
      where: { id, orderId, version, status: 'ACCEPTED', amountDeltaMinor: { gt: 0n } },
      include: { charge: alternativeCharge },
    })
    if (!option) throw new StoreError('گزینهٔ پذیرفته‌شده پیدا نشد', 404)
    const status = alternativeSettlement(option)
    if (status === 'PAID') return null
    const child = option.charge?.childOrder
    const childOrderId = option.charge?.childOrderId
    if (!childOrderId || child?.status !== 'PENDING' || status !== 'PAYMENT_REQUIRED') {
      throw new StoreError('فاکتور اختلاف قیمت قابل پرداخت نیست', 409)
    }
    const invoice = await tx.invoice.findFirst({
      where: { orderId: childOrderId, userId: actor.id, status: 'UNPAID', walletAppliedMinor: 0n,
        totalMinor: option.amountDeltaMinor, currency: option.currency, gatewayId: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      select: { id: true, number: true },
    })
    if (!invoice) throw new StoreError('فاکتور اختلاف قیمت قابل پرداخت نیست', 409)
    const claim = await tx.invoice.updateMany({
      where: { id: invoice.id, status: 'UNPAID', walletAppliedMinor: 0n, totalMinor: option.amountDeltaMinor,
        currency: option.currency, gatewayId: null, receipts: { none: { status: 'PENDING' } },
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      data: { walletAppliedMinor: option.amountDeltaMinor, walletApplied: legacyNumber(option.amountDeltaMinor, option.currency) },
    })
    if (claim.count !== 1) throw new StoreError('وضعیت فاکتور تغییر کرده است. سفارش را تازه کنید.', 409)
    const key = `store-alternative-pay:${id}`
    const debit = await moveWallet({
      userId: actor.id, orderId: childOrderId, invoiceId: invoice.id,
      currency: option.currency, amount: minorToDecimal(-option.amountDeltaMinor, option.currency),
      description: `اختلاف قیمت گزینهٔ جایگزین · ${invoice.number}`, type: 'PURCHASE', idempotencyKey: key,
    }, tx)
    if (!debit.ok) throw new StoreError(debit.message || 'موجودی کیف پول برای پرداخت اختلاف قیمت کافی نیست', 409)
    const settled = await markInvoicePaid({
      invoiceId: invoice.id, provider: 'WALLET', amount: 0, raw: { source: 'store-alternative' }, genericManualReview: true,
    }, tx)
    if (!settled.ok) throw new StoreError('تسویهٔ فاکتور اختلاف قیمت انجام نشد', 409)
    await serviceAudit(tx, req, actor, orderId, 'alternative.pay', { alternativeId: id, invoiceId: invoice.id })
    return settled.invoice
  })
  if (settledInvoice) await publishInvoiceSettlement(settledInvoice)
  return readOrderServices(orderId, actor, false)
}
