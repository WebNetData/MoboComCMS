import type { Prisma } from '@prisma/client'
import type { NextRequest } from 'next/server'
import { isModuleEnabled } from '@/extensions/server/modules'
import { requireUser } from '@/modules/identity/server/access'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { PayError } from '@/modules/billing/domain/pay'
import type { PayInvoiceMessage } from '@/modules/billing/domain/pay-order-followup'
import { payTransaction } from './context'

const paidCustomerKey = (id: string) => 'pay-invoice-paid:' + id
const rejectedReceiptPrefix = (id: string) => 'pay-invoice-receipt-rejected:' + id + ':'

export function notifyLinkedPayCustomer(tx: Prisma.TransactionClient, paymentId: string, userId: number) {
  return createInboxEvent({
    userId, kind: 'MOBOCOM_PAY', dedupeKey: paidCustomerKey(paymentId), titleFa: 'پرداخت فاکتور تأیید شد',
    titleEn: 'Invoice payment confirmed', href: '/dashboard/invoices', channels: [],
  }, tx)
}

export function notifyPayReceiptRejection(tx: Prisma.TransactionClient, payment: { id: string; payerAccountId: number | null }, receiptId: number) {
  if (payment.payerAccountId === null) return
  return createInboxEvent({
    userId: payment.payerAccountId, kind: 'MOBOCOM_PAY', dedupeKey: rejectedReceiptPrefix(payment.id) + receiptId,
    titleFa: 'رسید فاکتور رد شد', titleEn: 'Invoice receipt declined', href: '/dashboard/invoices', channels: [],
  }, tx)
}

export function customerPayInvoiceMessages(req: NextRequest, id: string) {
  if (!/^[A-Za-z0-9_-]{32}$/.test(id)) throw new PayError('شناسهٔ پرداخت معتبر نیست', 422)
  return payTransaction(async tx => {
    const user = await requireUser(req, tx)
    if (!user) throw new PayError('ابتدا وارد حساب موبوکام شوید', 401)
    if (!await isModuleEnabled('mobocom-pay', tx)) throw new PayError('موبوکام پی غیرفعال است', 404)
    const payment = await tx.payPayment.findFirst({
      where: { id, payerAccountId: user.id }, select: { refundRequest: { select: { id: true } }, invoice: {
        select: { receipts: { where: { status: 'REJECTED' }, orderBy: { id: 'desc' }, take: 51, select: { id: true } } },
      } },
    })
    if (!payment) throw new PayError('پرداخت پیدا نشد', 404)
    const keys = [paidCustomerKey(id)]
    if (payment.refundRequest) {
      for (const type of ['reviewed', 'completed', 'released']) keys.push(`pay-refund-${type}:${payment.refundRequest.id}`)
    }
    for (const receipt of payment.invoice?.receipts ?? []) keys.push(rejectedReceiptPrefix(id) + receipt.id)
    const events = await tx.userNotification.findMany({
      where: { userId: user.id, kind: 'MOBOCOM_PAY', dedupeKey: { in: keys },
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 51,
      select: { id: true, titleFa: true, bodyFa: true, createdAt: true },
    })
    const items: PayInvoiceMessage[] = events.slice(0, 50).reverse().map(event => ({
      id: event.id, title: event.titleFa, body: event.bodyFa, at: event.createdAt.toISOString(),
    }))
    return { items, hasMore: events.length > 50 }
  })
}
