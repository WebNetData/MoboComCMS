import type { DashboardPayPayments, DashboardPaySettlements } from '@/modules/billing/domain/dashboard-finance'
import { tehranDay } from '@/shared/time/day'
import { payContext, payTransaction, type PayActor } from './context'
import { paymentStatusFilter } from './payment-view'
import { settlementQueuePhases } from './settlement-center/queue'

const todayThrough = (now: Date) => ({ gte: new Date(`${tehranDay(now)}T00:00:00+03:30`), lte: now })

export function dashboardPayPayments(actor: PayActor, now = new Date()): Promise<DashboardPayPayments> {
  return payTransaction(async tx => {
    await payContext(actor, tx, 'mobocom-pay.manage')
    const [pending, underReview, paidToday] = await Promise.all([
      tx.payPayment.count({ where: paymentStatusFilter('PENDING', now) }),
      tx.payPayment.count({ where: paymentStatusFilter('UNDER_REVIEW', now) }),
      tx.payPayment.count({ where: { status: 'PAID', paidAt: todayThrough(now) } }),
    ])
    return { memberId: actor.id, asOf: now.toISOString(), pending, underReview, paidToday }
  })
}

export function dashboardPaySettlements(actor: PayActor, now = new Date()): Promise<DashboardPaySettlements> {
  return payTransaction(async tx => {
    await payContext(actor, tx, 'mobocom-pay.settle')
    const phases = settlementQueuePhases(now)
    // Terminal rows are closed by the settlement command. Prisma timestamps
    // that status update on the row, independently of the audit session clock.
    const closedToday = { updatedAt: todayThrough(now) }
    const [due, scheduled, approved, paidRecordedToday, rejectedToday] = await Promise.all([
      tx.paySettlement.count({ where: phases.due }),
      tx.paySettlement.count({ where: phases.scheduled }),
      tx.paySettlement.count({ where: phases.approved }),
      tx.paySettlement.count({ where: { ...closedToday, status: 'PAID' } }),
      tx.paySettlement.count({ where: { ...closedToday, status: 'REJECTED' } }),
    ])
    return { memberId: actor.id, asOf: now.toISOString(), due, scheduled, approved, paidRecordedToday, rejectedToday }
  })
}
