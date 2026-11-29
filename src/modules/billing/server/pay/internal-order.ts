import type { Prisma } from '@prisma/client'
import { PayError } from '@/modules/billing/domain/pay'
import type { PayInternalOrderView } from '@/modules/billing/domain/pay-order-followup'
import { payAudit, payTransaction, type PayActor } from './context'
import { merchantRead } from './views'

const fields = { reference: true, note: true, version: true } as const
const blank: PayInternalOrderView = { reference: '', note: '', version: 0 }

async function ownedPayment(actor: PayActor, tx: Prisma.TransactionClient, id: string) {
  if (actor.machine) throw new PayError('نشست پذیرنده لازم است', 403)
  const merchant = await merchantRead(actor, tx)
  const payment = merchant && await tx.payPayment.findFirst({
    where: { id, merchantId: merchant.id }, select: { id: true, internalOrder: { select: fields } },
  })
  if (!payment) throw new PayError('پرداخت پیدا نشد', 404)
  return payment
}

export function readInternalPayOrder(actor: PayActor, id: string) {
  return payTransaction(async tx => (await ownedPayment(actor, tx, id)).internalOrder ?? blank)
}

export function saveInternalPayOrder(actor: PayActor, id: string, input: Record<string, unknown>) {
  const { version } = input
  const reference = typeof input.reference === 'string' ? input.reference.trim() : null
  const note = typeof input.note === 'string' ? input.note.trim() : null
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0 ||
      reference === null || reference.length > 80 || /[\x00-\x1f\x7f]/.test(reference) ||
      note === null || note.length > 1000 || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(note))
    throw new PayError('نسخه، مرجع داخلی یا یادداشت معتبر نیست', 422)
  return payTransaction(async tx => {
    const { internalOrder } = await ownedPayment(actor, tx, id)
    if ((internalOrder?.version ?? 0) !== version) throw new PayError('یادداشت هم‌زمان تغییر کرده است؛ دوباره بارگذاری کنید', 409)
    if ((internalOrder ?? blank).reference === reference && (internalOrder ?? blank).note === note) return internalOrder ?? blank
    const saved = { reference, note, version: version + 1 }
    if (!internalOrder) {
      await tx.payInternalOrder.create({ data: { paymentId: id, ...saved } })
    } else {
      const changed = await tx.payInternalOrder.updateMany({ where: { paymentId: id, version }, data: saved })
      if (changed.count !== 1) throw new PayError('یادداشت هم‌زمان تغییر کرده است؛ دوباره بارگذاری کنید', 409)
    }
    await payAudit(tx, actor, 'payment.internal-order.update', id, { version: saved.version })
    return saved
  })
}
