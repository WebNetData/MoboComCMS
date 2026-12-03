import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { EXPERT_ASSIGNMENT_SCOPE, isMixedOrder } from '@/modules/store/server/order-conversation/scope'
import { customerOrderLineDeliveries } from '@/modules/store/server/line-delivery'
import { VIRTUAL_ORDER } from '@/modules/store/server/staff-delivery'

export type CustomerOrderAction =
  | { kind: 'secure'; count: number }
  | { kind: 'conversation'; ticketId: number }
  | { kind: 'charge'; count: number }
  | { kind: 'alternative'; count: number }
  | { kind: 'alternative-payment' }
  | { kind: 'payment'; invoiceNumber: string }

const waitingTicket = (userId: number) => ({
  userId, status: 'PENDING', expertRequestKey: { startsWith: 'store:' },
}) satisfies Prisma.TicketWhereInput

/** The queue is a projection of currently actionable work owned by this buyer. */
export async function customerOrderActions(userId: number, orderId?: number, reader: Prisma.TransactionClient = db, now = new Date()) {
  const secure = { status: 'OPEN', expiresAt: { gt: now } }
  const offered = { status: 'OFFERED', expiresAt: { gt: now } }
  const payable = { status: 'ACCEPTED', childOrder: { is: { userId, status: 'PENDING', invoice: { is: { userId, status: 'UNPAID' } } } } }
  const ticket = waitingTicket(userId)
  const openWork = { OR: [{ secureRequests: { some: secure } }, { supportTickets: { some: ticket } }] }
  const charges = { OR: [offered, payable] }
  const rows = await reader.order.findMany({
    where: {
      ...(orderId === undefined ? {} : { id: orderId }),
      userId, status: 'PAID', productId: { not: null }, invoice: { is: { userId, status: 'PAID' } },
      user: { is: { status: 'ACTIVE', erasedAt: null } },
      OR: [
        { AND: [EXPERT_ASSIGNMENT_SCOPE, openWork] },
        { AND: [VIRTUAL_ORDER, { productDelivery: { is: { status: { in: ['PENDING', 'PROCESSING'] } } }, OR: [{ serviceCharges: { some: charges } }, { alternatives: { some: offered } }] }] },
      ],
    },
    select: {
      id: true, assigneeId: true, lines: { select: { kind: true } }, productDelivery: { select: { status: true } },
      secureRequests: { where: secure, select: { requestedById: true } },
      supportTickets: {
        where: ticket,
        select: { id: true, expertRequestKey: true, messages: { where: { internal: false }, orderBy: { id: 'desc' }, take: 1, select: { fromAdmin: true } } },
      },
      serviceCharges: {
        where: charges,
        select: { status: true, alternative: { select: { status: true } }, childOrder: { select: { invoice: { select: { number: true } } } } },
        orderBy: { id: 'asc' },
      },
      _count: { select: { alternatives: { where: offered } } },
    },
  })
  const results = new Map<number, CustomerOrderAction[]>()
  for (const order of rows) {
    const actions: CustomerOrderAction[] = []
    const secureCount = order.secureRequests.filter(request => request.requestedById === order.assigneeId).length
    const question = order.supportTickets.find(thread => thread.expertRequestKey === `store:${order.id}` && thread.messages[0]?.fromAdmin)
    const mixed = isMixedOrder(order.lines)
    if (secureCount || question) {
      // The assignment scope is a coarse query for mixed carts. Check actual
      // refunds and code allocation through the canonical line projection.
      const actionable = mixed
        ? (await customerOrderLineDeliveries(userId, order.id, false, reader)).some(line => (line.mode === 'MANUAL' || line.staffFallback) && ['PENDING', 'PROCESSING', 'PARTIAL'].includes(line.status))
        : ['PENDING', 'PROCESSING'].includes(order.productDelivery?.status || '')
      if (actionable && secureCount) actions.push({ kind: 'secure', count: secureCount })
      if (actionable && question) actions.push({ kind: 'conversation', ticketId: question.id })
    }
    const offeredCount = order.serviceCharges.filter(charge => charge.status === 'OFFERED').length
    if (!mixed && ['PENDING', 'PROCESSING'].includes(order.productDelivery?.status || '')) {
      if (offeredCount) actions.push({ kind: 'charge', count: offeredCount })
      if (order._count.alternatives) actions.push({ kind: 'alternative', count: order._count.alternatives })
      for (const charge of order.serviceCharges) {
        const invoice = charge.childOrder?.invoice
        if (charge.status === 'ACCEPTED' && invoice) {
          if (charge.alternative?.status === 'ACCEPTED') actions.push({ kind: 'alternative-payment' })
          else if (!charge.alternative) actions.push({ kind: 'payment', invoiceNumber: invoice.number })
        }
      }
    }
    if (actions.length) results.set(order.id, actions)
  }
  return results
}
