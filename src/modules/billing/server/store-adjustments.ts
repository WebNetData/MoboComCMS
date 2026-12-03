import type { Prisma } from '@prisma/client'
import { StoreError } from '@/modules/store/domain/store'
import { moveWallet } from '@/modules/wallet/server/wallet'
import { legacyNumber, minorToDecimal } from '@/shared/money'

export const storeAdjustmentPayment = {
  eventKey: { startsWith: 'store-adjustment:' },
  status: 'REFUNDED',
  amountMinor: { lt: 0n },
} satisfies Prisma.PaymentWhereInput

export async function creditedStoreAdjustments(tx: Pick<Prisma.TransactionClient, 'payment'>, orderId: number) {
  const { _sum } = await tx.payment.aggregate({ where: { ...storeAdjustmentPayment, orderId }, _sum: { amountMinor: true } })
  return -(_sum.amountMinor ?? 0n)
}

/**
 * An exact wallet credit against a paid Store invoice. Its payment journal and
 * wallet entry commit with the initiating workflow under the returns/order lock.
 */
export async function creditStoreAdjustment(tx: Prisma.TransactionClient, input: {
  orderId: number
  amountMinor: bigint
  currency: string
  reason: 'ALTERNATIVE_PRICE' | 'EXPRESS_DEADLINE'
  key: string
  actorUserId: number | null
}) {
  const { orderId, amountMinor, currency, reason, key, actorUserId } = input
  if (amountMinor <= 0n || !/^[1-9]\d{0,14}$/.test(key)) throw new StoreError('اطلاعات اصلاح مبلغ معتبر نیست', 422)
  await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`
  const eventKey = `store-adjustment:${reason}:${orderId}:${key}`
  const previous = await tx.payment.findUnique({ where: { eventKey } })
  if (previous) {
    if (previous.orderId !== orderId || previous.currency !== currency || previous.amountMinor !== -amountMinor ||
      previous.status !== 'REFUNDED') throw new StoreError('اصلاح مبلغ قبلاً با شرایط دیگری ثبت شده است', 409)
    return previous
  }
  const order = await tx.order.findFirst({
    where: { id: orderId, status: 'PAID', saleSource: 'ONLINE', productId: { not: null }, userId: { not: null } },
    select: { userId: true, totalMinor: true, currency: true, invoice: { select: { id: true, status: true, userId: true, totalMinor: true, currency: true } } },
  })
  const invoice = order?.invoice
  if (!order?.userId || order.currency !== currency || invoice?.status !== 'PAID' ||
    invoice.currency !== currency || order.totalMinor !== invoice.totalMinor || invoice.userId !== order.userId) {
    throw new StoreError('فاکتور پرداخت‌شدهٔ سفارش برای اصلاح مبلغ در دسترس نیست', 409)
  }
  const [returns, credits] = await Promise.all([
    tx.returnRequest.aggregate({ where: { orderId, status: 'REFUNDED' }, _sum: { refundMinor: true } }),
    creditedStoreAdjustments(tx, orderId),
  ])
  const remaining = invoice.totalMinor - (returns._sum.refundMinor ?? 0n) - credits
  if (amountMinor >= remaining) throw new StoreError('ماندهٔ فاکتور برای این اصلاح مبلغ کافی نیست', 409)
  const description = reason === 'EXPRESS_DEADLINE' ? 'بازگشت هزینهٔ سرویس فوری' : 'بازگشت اختلاف قیمت پیشنهاد جایگزین'
  const credit = await moveWallet({
    userId: order.userId, orderId, invoiceId: invoice.id, adminId: actorUserId,
    amount: minorToDecimal(amountMinor, currency), currency, type: 'REFUND', description,
    idempotencyKey: eventKey,
  }, tx)
  if (!credit.ok) throw new StoreError(credit.message || 'واریز اصلاح مبلغ انجام نشد', 409)
  const payment = await tx.payment.create({ data: {
    userId: order.userId, orderId, invoiceId: invoice.id, provider: 'WALLET', eventKey,
    currency, amountMinor: -amountMinor, amount: -legacyNumber(amountMinor, currency), status: 'REFUNDED',
    raw: JSON.stringify({ source: 'store-adjustment', reason, walletTxId: credit.txId }), confirmedAt: new Date(),
  } })
  const { reverseStoreAdjustmentPoints } = await import('@/modules/store/server/marketing')
  await reverseStoreAdjustmentPoints(tx, { id: orderId, userId: order.userId, totalMinor: invoice.totalMinor }, amountMinor, eventKey)
  return payment
}
