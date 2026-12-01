import type { Prisma } from '@prisma/client'
import { PayError } from '@/modules/billing/domain/pay'
import type { PayActionAlert, PayActionAlertKind, PayActionAlerts } from '@/modules/billing/domain/pay-reconciliation-day'
import { payContext, payTransaction, type PayActor } from './context'
import { smsWatchMs } from './transfer-operations/sms-health'
import { operationalAlerts } from './action-alerts/operational'
import { smsBindingMarker, smsTypeMarker } from './action-alerts/operational'

const paymentFields = { id: true, externalId: true, merchant: { select: { name: true } } } as const
type AlertPayment = Prisma.PayPaymentGetPayload<{ select: typeof paymentFields }>

function alert(kind: PayActionAlertKind, payment: AlertPayment, at: Date): PayActionAlert {
  return { kind, id: payment.id, order: payment.externalId, merchant: payment.merchant.name, since: at.toISOString() }
}

export function payActionAlerts(actor: PayActor): Promise<PayActionAlerts> {
  if (actor.machine) throw new PayError('هشدارهای مدیریت به نشست کاربری نیاز دارند', 403)
  return payTransaction(async tx => {
    await payContext(actor, tx, 'mobocom-pay.manage')
    const now = new Date()
    const smsWhere = {
      status: 'PENDING',
      createdAt: { lte: new Date(+now - smsWatchMs) },
      autoCollection: { status: 'UNDER_REVIEW', noticeId: null, sourceTypes: { contains: smsTypeMarker }, sourceBindings: { contains: smsBindingMarker } },
      invoice: { status: 'UNPAID', payCollection: { status: 'PENDING' } },
    } satisfies Prisma.PaymentReceiptWhereInput
    const botWhere = { status: { in: ['BLOCKED', 'UNKNOWN'] }, payment: { status: 'PAID' } } satisfies Prisma.PayBotDeliveryWhereInput
    const botQueue = (status: 'BLOCKED' | 'UNKNOWN') => tx.payBotDelivery.findMany({
      where: { ...botWhere, status }, take: 8, orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
      select: { updatedAt: true, payment: { select: paymentFields } },
    })
    const [smsCount, sms, botCounts, blocked, unknown, operational] = await Promise.all([
      tx.paymentReceipt.count({ where: smsWhere }),
      tx.paymentReceipt.findMany({ where: smsWhere, take: 8, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { createdAt: true, invoice: { select: { payCollection: { select: paymentFields } } } } }),
      tx.payBotDelivery.groupBy({ by: ['status'], where: botWhere, _count: { _all: true } }),
      botQueue('BLOCKED'),
      botQueue('UNKNOWN'),
      operationalAlerts(tx, now),
    ])
    const totals = {
      SMS_WAIT: smsCount,
      BOT_BLOCKED: botCounts.find(row => row.status === 'BLOCKED')?._count._all ?? 0,
      BOT_UNKNOWN: botCounts.find(row => row.status === 'UNKNOWN')?._count._all ?? 0,
    }
    const items = [
      ...blocked.map(row => alert('BOT_BLOCKED', row.payment, row.updatedAt)),
      ...unknown.map(row => alert('BOT_UNKNOWN', row.payment, row.updatedAt)),
      ...sms.flatMap(row => row.invoice.payCollection ? [alert('SMS_WAIT', row.invoice.payCollection, row.createdAt)] : []),
    ]
    return { asOf: now.toISOString(), totals, items, operational }
  })
}
