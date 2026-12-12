import { db } from '@/platform/database/prisma'

/** Counts for an already authorized current account. No message bodies or order data. */
export const unreadAlerts = (userId: number) => db.userNotification.count({ where: { userId, readAt: null } })
export const openSupportTickets = (userId: number) => db.ticket.count({ where: { userId, status: { in: ['OPEN', 'PENDING'] } } })
export const pendingDeliveries = (userId: number) => db.order.count({
  where: { userId, status: 'PAID', productDelivery: { status: { in: ['PENDING', 'PROCESSING', 'PACKED', 'SHIPPED'] } } },
})
