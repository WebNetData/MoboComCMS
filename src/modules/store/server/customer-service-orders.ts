import { isModuleEnabled } from '@/extensions/server/modules'
import { findExpertOrderTicketStates } from '@/modules/support/server/expert-order-ticket'
import { serviceOrderTracker } from '@/modules/support/domain/service-order-tracker'
import { db } from '@/platform/database/prisma'
import { FULFILMENT_LABEL, isFulfilmentStatus } from '@/modules/store/domain/store'
import { STORE_ASSIGNMENT_NOTE_PREFIX } from '@/modules/store/domain/order-events'
import { VIRTUAL_ORDER } from '@/modules/store/server/staff-delivery'

const assignment = { status: 'ASSIGNED', visible: false, note: { startsWith: STORE_ASSIGNMENT_NOTE_PREFIX } } as const
const openDeliveryStates = ['PENDING', 'PROCESSING', 'PACKED', 'SHIPPED']

/** The signed-in buyer's virtual service work; excludes instantly delivered orders with no expert involvement. */
export async function customerStoreServiceOrders(userId: number, orderId?: number) {
  if (!await isModuleEnabled('store')) return []
  const rows = await db.order.findMany({
    where: {
      ...VIRTUAL_ORDER,
      userId,
      ...(orderId !== undefined ? { id: orderId } : {}),
      productId: { not: null },
      productDelivery: { isNot: null },
      OR: [
        { status: 'PAID', productDelivery: { is: { status: { in: openDeliveryStates } } } },
        { assigneeId: { not: null } },
        { events: { some: assignment } },
      ],
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: orderId === undefined ? 60 : 1,
    select: {
      id: true, createdAt: true, status: true, assigneeId: true,
      product: { select: { name: true } },
      lines: { select: { name: true }, orderBy: { line: 'asc' }, take: 1 },
      productDelivery: { select: { status: true } },
      events: { where: assignment, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 1, select: { createdAt: true } },
    },
  })
  const tickets = await findExpertOrderTicketStates(db, userId, rows.map(row => ({ key: `store:${row.id}`, orderId: row.id })))
  return rows.map(row => {
    const status = row.productDelivery?.status ?? 'PENDING'
    const active = row.status === 'PAID' && openDeliveryStates.includes(status)
    const stage = row.status === 'REFUNDED' ? 'بازپرداخت شد'
      : row.status !== 'PAID' ? 'لغو شد'
      : status === 'PENDING' ? row.assigneeId === null ? 'در صف کارشناس' : 'در دست کارشناس'
      : isFulfilmentStatus(status) ? FULFILMENT_LABEL[status] : 'در حال بررسی'
    return {
      id: row.id, title: row.lines[0]?.name || row.product?.name || 'خدمت فروشگاه', createdAt: row.createdAt.toISOString(),
      tracker: serviceOrderTracker(stage, row.events[0]?.createdAt ?? null, tickets.get(`store:${row.id}`), active),
    }
  })
}
