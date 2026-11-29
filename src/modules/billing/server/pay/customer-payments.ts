import type { NextRequest } from 'next/server'
import { isModuleEnabled } from '@/extensions/server/modules'
import { requireUser } from '@/modules/identity/server/access'
import { normalizeMobile } from '@/modules/sms/domain/sms'
import { PayError } from '@/modules/billing/domain/pay'
import { storedPayOrder } from '@/modules/billing/domain/pay-order'
import { payAudit, payTransaction } from './context'
import { requirePayPayer } from './payer'
import { collectionProjection, paymentView } from './payment-view'

export async function claimCustomerPayment(req: NextRequest, id: string) {
  return payTransaction(async tx => {
    const user = await requireUser(req, tx)
    if (!user) throw new PayError('ابتدا وارد حساب موبوکام شوید', 401, 'PAY_ACCOUNT_LOGIN')
    const { phone } = await requirePayPayer(req, id, tx)
    const member = await tx.user.findUnique({ where: { id: user.id }, select: { phone: true, phoneVerifiedAt: true } })
    if (!member?.phoneVerifiedAt || normalizeMobile(member.phone) !== phone)
      throw new PayError('شمارهٔ تأییدشدهٔ حساب باید با شمارهٔ این پرداخت یکسان باشد', 403)
    const current = await tx.payPayment.findUniqueOrThrow({ where: { id }, select: { payerAccountId: true } })
    if (current.payerAccountId === user.id) return { linked: true }
    const linked = await tx.payPayment.updateMany({ where: { id, payerAccountId: null }, data: { payerAccountId: user.id } })
    if (linked.count !== 1) throw new PayError('این پرداخت به حساب دیگری متصل است', 409)
    await payAudit(tx, { ...user, req }, 'payment.customer-linked', id)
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
      include: { invoice: { select: { ...collectionProjection.select, number: true } }, merchant: { select: { name: true } } },
    })
    return { hasMore: rows.length > 50, items: rows.slice(0, 50).map(row => {
      const view = paymentView(row)
      return {
        id: view.id, order: view.externalId, invoice: row.invoice?.number ?? null, merchant: row.merchant.name,
        totalRial: view.customerAmountRial ?? view.totalRial, status: view.status, expiresAt: view.expiresAt, url: view.checkoutUrl,
        details: storedPayOrder(row.orderDetails),
      }
    }) }
  })
}
