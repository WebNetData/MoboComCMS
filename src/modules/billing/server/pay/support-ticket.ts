import { PayError } from '@/modules/billing/domain/pay'
import { requirePerm } from '@/modules/identity/server/access'
import { allowedDepartmentSlugs, heldByAnother } from '@/modules/support/server/department-access'
import { payAudit, payContext, payTransaction, type PayActor } from './context'

export function linkPaySupportTicket(actor: PayActor, id: string, ticketId: number) {
  return payTransaction(async tx => {
    await payContext(actor, tx, 'mobocom-pay.manage')
    const staff = await requirePerm(actor.req, 'tickets.handle', tx)
    if (!staff || staff.id !== actor.id || actor.machine) throw new PayError('دسترسی مدیریت تیکت لازم است', 403)
    const payment = await tx.payPayment.findUnique({ where: { id }, select: { payerAccountId: true } })
    if (!payment?.payerAccountId) throw new PayError('ابتدا پرداخت باید به حساب تأییدشدهٔ مشتری متصل باشد', 409)
    const departments = await allowedDepartmentSlugs(staff, tx)
    const ticket = await tx.ticket.findFirst({
      where: { id: ticketId, userId: payment.payerAccountId, ...(departments && { department: { in: departments } }) },
      select: { payPaymentId: true, orderId: true, subscriptionId: true, productId: true, storeWarrantyDeviceId: true, expertRequestKey: true, serviceContext: true, assignedToId: true, updatedAt: true },
    })
    if (!ticket) throw new PayError('تیکت قابل دسترسی برای این مشتری پیدا نشد', 404)
    if (ticket.payPaymentId === id) return { id: ticketId }
    if (heldByAnother(staff, ticket.assignedToId)) throw new PayError('تیکت در اختیار کارشناس دیگری است', 409)
    if (ticket.payPaymentId || ticket.orderId || ticket.subscriptionId || ticket.productId || ticket.storeWarrantyDeviceId || ticket.expertRequestKey || ticket.serviceContext)
      throw new PayError('تیکت به پروندهٔ دیگری متصل است', 409)
    const claim = await tx.ticket.updateMany({
      where: { id: ticketId, userId: payment.payerAccountId, payPaymentId: null, updatedAt: ticket.updatedAt }, data: { payPaymentId: id },
    })
    if (claim.count !== 1) throw new PayError('تیکت هم‌زمان تغییر کرد', 409)
    await payAudit(tx, actor, 'payment.ticket.linked', id, { ticketId })
    return { id: ticketId }
  })
}
