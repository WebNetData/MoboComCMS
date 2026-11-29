import { randomBytes } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { isModuleEnabled } from '@/extensions/server/modules'
import { PayError } from '@/modules/billing/domain/pay'
import { payTransaction } from './context'
import { requirePayPayer } from './payer'
import { collectionProjection, paymentView } from './payment-view'

export function issuePayReceiptCode(req: NextRequest, id: string) {
  return payTransaction(async tx => {
    await requirePayPayer(req, id, tx)
    const row = await tx.payPayment.findUniqueOrThrow({ where: { id }, select: {
      status: true, paidAt: true, walletTxId: true, receiptVerificationCode: true,
    } })
    if (row.status !== 'PAID' || !row.paidAt || !row.walletTxId)
      throw new PayError('کد استعلام پس از ثبت قطعی پرداخت در دسترس است', 409)
    if (row.receiptVerificationCode) return { code: row.receiptVerificationCode }
    const code = randomBytes(24).toString('base64url')
    const claim = await tx.payPayment.updateMany({
      where: { id, status: 'PAID', paidAt: row.paidAt, walletTxId: row.walletTxId, receiptVerificationCode: null },
      data: { receiptVerificationCode: code },
    })
    if (claim.count !== 1) {
      const current = await tx.payPayment.findUniqueOrThrow({ where: { id }, select: { status: true, receiptVerificationCode: true } })
      if (current.status !== 'PAID' || !current.receiptVerificationCode) throw new PayError('وضعیت پرداخت تغییر کرده است', 409)
      return { code: current.receiptVerificationCode }
    }
    return { code }
  })
}

export function verifyPayReceiptCode(code: string) {
  if (!/^[A-Za-z0-9_-]{32}$/.test(code)) throw new PayError('کد استعلام معتبر نیست', 404)
  return payTransaction(async tx => {
    if (!await isModuleEnabled('mobocom-pay', tx)) throw new PayError('استعلام رسید در دسترس نیست', 404)
    const row = await tx.payPayment.findUnique({ where: { receiptVerificationCode: code }, include: {
      merchant: { select: { name: true } }, invoice: collectionProjection,
    } })
    if (!row || row.status !== 'PAID' || !row.paidAt || !row.walletTxId) throw new PayError('رسید معتبر پیدا نشد', 404)
    const view = paymentView(row)
    return { merchant: row.merchant.name, totalRial: view.customerAmountRial ?? view.totalRial, paidAt: row.paidAt.toISOString(), status: 'PAID' as const }
  })
}
