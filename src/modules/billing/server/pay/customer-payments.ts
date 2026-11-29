import type { NextRequest } from 'next/server'
import { isModuleEnabled } from '@/extensions/server/modules'
import { requireUser } from '@/modules/identity/server/access'
import { normalizeMobile } from '@/modules/sms/domain/sms'
import { PayError } from '@/modules/billing/domain/pay'
import { storedPayOrder } from '@/modules/billing/domain/pay-order'
import { payAudit, payTransaction } from './context'
import { requirePayPayer } from './payer'
import { collectionProjection, paymentView } from './payment-view'
import { eligibleForRefundRequest, refundSummaryFields } from './refunds'
import { notifyLinkedPayCustomer } from './invoice-messages'

export async function claimCustomerPayment(req: NextRequest, id: string) {
  return payTransaction(async tx => {
    const user = await requireUser(req, tx)
    if (!user) throw new PayError('ابتدا وارد حساب موبوکام شوید', 401, 'PAY_ACCOUNT_LOGIN')
    const { phone } = await requirePayPayer(req, id, tx)
    const member = await tx.user.findUnique({ where: { id: user.id }, select: { phone: true, phoneVerifiedAt: true } })
    if (!member?.phoneVerifiedAt || normalizeMobile(member.phone) !== phone)
      throw new PayError('شمارهٔ تأییدشدهٔ حساب باید با شمارهٔ این پرداخت یکسان باشد', 403)
    const current = await tx.payPayment.findUniqueOrThrow({ where: { id }, select: { payerAccountId: true, status: true } })
    if (current.payerAccountId === user.id) return { linked: true }
    const linked = await tx.payPayment.updateMany({ where: { id, payerAccountId: null }, data: { payerAccountId: user.id } })
    if (linked.count !== 1) throw new PayError('این پرداخت به حساب دیگری متصل است', 409)
    await payAudit(tx, { ...user, req }, 'payment.customer-linked', id)
    if (current.status === 'PAID') await notifyLinkedPayCustomer(tx, id, user.id)
    return { linked: true }
  })
}

export function customerPayments(req: NextRequest) {
  return payTransaction(async tx => {
    const user = await requireUser(req, tx)
    if (!user) throw new PayError('ابتدا وارد حساب موبوکام شوید', 401)
    if (!await isModuleEnabled('mobocom-pay', tx)) return { items: [], hasMore: false }
    const rows = await tx.payPayment.findMany({
      where: { payerAccountId: user.id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 51,
      include: { invoice: { select: { ...collectionProjection.select, number: true,
        receipts: { where: { status: 'PENDING' }, take: 1, select: { id: true } },
      } }, merchant: { select: { name: true } }, refundRequest: { select: { ...refundSummaryFields, releaseNote: true } },
        supportTickets: { where: { userId: user.id }, orderBy: { id: 'desc' }, take: 5,
          select: { id: true, status: true, appealedPayReceiptId: true } },
      },
    })
    const shown = rows.slice(0, 50)
    const invoiceIds = shown.flatMap(row => row.invoiceId ? [row.invoiceId] : [])
    const recentReceipts = invoiceIds.length ? await tx.paymentReceipt.findMany({
      where: { invoiceId: { in: invoiceIds } }, orderBy: [{ invoiceId: 'asc' }, { id: 'desc' }],
      distinct: ['invoiceId'], select: { invoiceId: true, id: true, status: true, adminNote: true },
    }) : []
    const receipts = new Map(recentReceipts.map(receipt => [receipt.invoiceId, receipt]))
    return { hasMore: rows.length > 50, items: shown.map(row => {
      const view = paymentView(row)
      const receipt = row.invoiceId ? receipts.get(row.invoiceId) : undefined
      return {
        id: view.id, order: view.externalId, invoice: row.invoice?.number ?? null, merchant: row.merchant.name,
        totalRial: view.customerAmountRial ?? view.totalRial, status: view.status, expiresAt: view.expiresAt, url: view.checkoutUrl,
        details: storedPayOrder(row.orderDetails),
        refundRequest: row.refundRequest && { status: row.refundRequest.status,
          decisionNote: row.refundRequest.releaseNote || row.refundRequest.decisionNote },
        canRequestRefund: !row.refundRequest && eligibleForRefundRequest(row),
        rejectedReceipt: receipt?.status === 'REJECTED' ? { id: receipt.id, reason: receipt.adminNote } : null,
        supportTickets: row.supportTickets,
      }
    }) }
  })
}
