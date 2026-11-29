import { randomUUID } from 'node:crypto'
import { PayError } from '@/modules/billing/domain/pay'
import { storedPayOrder } from '@/modules/billing/domain/pay-order'
import { merchantFor, payAudit, payTransaction, type PayActor } from './context'
import { createPayPayment } from './payments'

export function changeMerchantPaymentLifecycle(actor: PayActor, id: string, action: 'cancel' | 'replace') {
  if (actor.machine) throw new PayError('نشست پذیرنده لازم است', 403)
  return payTransaction(async tx => {
    const merchant = await merchantFor(actor, tx)
    const row = await tx.payPayment.findFirst({
      where: { id, merchantId: merchant.id },
      include: { botDelivery: { select: { id: true } }, replacementPayment: { select: { id: true } } },
    })
    if (!row) throw new PayError('پرداخت پیدا نشد', 404)
    if (action === 'replace' && row.replacementPayment) return { id: row.replacementPayment.id }
    if (row.botDelivery || row.status === 'PAID' || row.invoiceId || row.gatewayAttemptStatus || row.transferReference || row.walletTxId ||
        await tx.payBankEvent.count({ where: { OR: [{ paymentId: id }, { targetPaymentId: id }] } }))
      throw new PayError('پرداخت شروع شده یا مدرک دارد؛ تغییر را از پروندهٔ پرداخت پیگیری کنید', 409, 'PAY_ORDER_UNDER_REVIEW')
    if (row.status !== 'CANCELLED') {
      if (!['PENDING', 'EXPIRED'].includes(row.status)) throw new PayError('وضعیت اجازهٔ لغو نمی‌دهد', 409)
      const claim = await tx.payPayment.updateMany({
        where: { id, status: row.status, merchantId: merchant.id, invoiceId: null, gatewayAttemptStatus: '', transferReference: '', walletTxId: null,
          botDelivery: { is: null }, bankAttestations: { none: {} }, bankEvent: { is: null } },
        data: { status: 'CANCELLED' },
      })
      if (claim.count !== 1) throw new PayError('پرداخت هم‌زمان تغییر کرد', 409)
      await payAudit(tx, actor, 'payment.cancel', id)
    }
    if (action === 'cancel') return { id }
    const order = storedPayOrder(row.orderDetails)
    const externalId = row.externalId.slice(0, 65) + '-R-' + randomUUID().replaceAll('-', '')
    const replacement = await createPayPayment(actor, { terminalId: row.terminalId, externalId, amountRial: row.amountMinor.toString(),
      ...(row.requestedGatewayRef && { gatewayRef: row.requestedGatewayRef }), description: order.summary, items: order.items,
    }, randomUUID(), tx)
    const attached = await tx.payPayment.updateMany({
      where: { id: replacement.id, replacesPaymentId: null, status: 'PENDING', merchantId: merchant.id },
      data: { replacesPaymentId: id },
    })
    if (attached.count !== 1) throw new PayError('ساخت فاکتور جایگزین هم‌زمان تغییر کرد', 409)
    await payAudit(tx, actor, 'payment.replace', id, { replacementId: replacement.id })
    return { id: replacement.id }
  })
}
