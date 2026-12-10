import { db } from '@/platform/database/prisma'
import { isModuleEnabled } from '@/extensions/server/modules'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { activeOperationsStaff, runNoticeTransaction } from '@/modules/notifications/server/operations-recipient'
import { deliveryAttentionWhere } from './store-attention'
import { buyerFulfillmentQuality } from '@/modules/store/server/fulfillment-quality'
import { STORE_DELIVERY_FEEDBACK } from '@/modules/notifications/domain/commercial-notices'

const DAY = 86_400_000
const RETURN_STATES = ['REQUESTED', 'APPROVED', 'REFUNDED']
const staffKey = (id: number, version: Date) => `store-delivery-attention:${id}:${version.getTime()}`
const feedbackKey = (id: number) => `store-delivery-feedback:${id}`

async function notifyStaff(now: Date) {
  const rows = await db.$queryRaw<{ orderId: number; updatedAt: Date }[]>`
    SELECT d."orderId", d."updatedAt" FROM "ProductDelivery" d
    JOIN "Order" o ON o.id = d."orderId" JOIN "Invoice" i ON i."orderId" = o.id
    WHERE d.status IN ('PENDING','PROCESSING','PACKED','SHIPPED') AND d."updatedAt" <= ${new Date(now.getTime() - DAY)}
      AND o.status = 'PAID' AND o."saleSource" = 'ONLINE' AND i.status = 'PAID'
      AND NOT EXISTS (SELECT 1 FROM "UserNotification" n WHERE n."dedupeKey" = 'store-delivery-attention:' || o.id || ':' || (EXTRACT(EPOCH FROM d."updatedAt") * 1000)::bigint)
    ORDER BY d."updatedAt" DESC, o.id LIMIT 30
  `
  let count = 0
  for (const row of rows) count += await runNoticeTransaction(async tx => {
    if (!await isModuleEnabled('store', tx)) return 0
    const current = await tx.productDelivery.findFirst({ where: { AND: [deliveryAttentionWhere(now), row] },
      select: { order: { select: { assigneeId: true } } } })
    if (!current) return 0
    const key = staffKey(row.orderId, row.updatedAt)
    if (await tx.userNotification.findUnique({ where: { dedupeKey: key }, select: { id: true } })) return 0
    const recipient = await activeOperationsStaff(tx, 'orders.manage', 'orders.manage', current.order.assigneeId)
    if (!recipient) return 0
    await createInboxEvent({ userId: recipient.id, kind: 'STORE_DELIVERY_ATTENTION', dedupeKey: key, channels: [],
      titleFa: 'سفارش بدون به‌روزرسانی تحویل', titleEn: 'Store order needs a delivery update', href: `/admin/store/orders/${row.orderId}` }, tx)
    return 1
  })
  return count
}

async function inviteFeedback(now: Date) {
  const from = new Date(now.getTime() - 14 * DAY), to = new Date(now.getTime() - DAY)
  const rows = await db.$queryRaw<{ orderId: number; userId: number }[]>`
    SELECT d."orderId", o."userId" FROM "ProductDelivery" d
    JOIN "Order" o ON o.id = d."orderId" JOIN "Invoice" i ON i."orderId" = o.id JOIN "User" u ON u.id = o."userId"
    WHERE d.status = 'DELIVERED' AND d."deliveredAt" > ${from} AND d."deliveredAt" <= ${to}
      AND o.status = 'PAID' AND o."saleSource" = 'ONLINE' AND i.status = 'PAID'
      AND u.status = 'ACTIVE' AND u."erasedAt" IS NULL AND u."marketingOptIn"
      AND NOT EXISTS (SELECT 1 FROM "ReturnRequest" r WHERE r."orderId" = o.id AND r.status IN ('REQUESTED', 'APPROVED', 'REFUNDED'))
      AND NOT EXISTS (SELECT 1 FROM "Ticket" t WHERE t."orderId" = o.id AND t.status <> 'CLOSED')
      AND EXISTS (
        SELECT 1 FROM "OrderLine" l WHERE l."orderId" = o.id AND l."sellerId" IS NULL AND l."sellerStatus" <> 'CANCELLED'
          AND NOT EXISTS (SELECT 1 FROM "OrderLineQualityEvaluation" q WHERE q."lineId" = l.id)
      )
      AND NOT EXISTS (SELECT 1 FROM "UserNotification" n WHERE n."dedupeKey" = 'store-delivery-feedback:' || o.id)
    ORDER BY d."deliveredAt", o.id LIMIT 30
  `
  let count = 0
  for (const row of rows) count += await runNoticeTransaction(async tx => {
    if (!await isModuleEnabled('store', tx)) return 0
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${row.userId} FOR UPDATE`
    const delivery = await tx.productDelivery.findFirst({
      where: { orderId: row.orderId, status: 'DELIVERED', deliveredAt: { gt: from, lte: to }, order: {
        userId: row.userId, status: 'PAID', saleSource: 'ONLINE', invoice: { is: { status: 'PAID' } },
        user: { is: { status: 'ACTIVE', erasedAt: null, marketingOptIn: true } },
        returns: { none: { status: { in: RETURN_STATES } } }, supportTickets: { none: { status: { not: 'CLOSED' } } },
      } }, select: { deliveredAt: true },
    })
    if (!delivery?.deliveredAt) return 0
    const key = feedbackKey(row.orderId)
    if (await tx.userNotification.findUnique({ where: { dedupeKey: key }, select: { id: true } })) return 0
    const evaluations = await buyerFulfillmentQuality(row.userId, row.orderId, undefined, tx)
    if (!evaluations.some(line => line.rating === null)) return 0
    await createInboxEvent({ userId: row.userId, kind: STORE_DELIVERY_FEEDBACK, dedupeKey: key, channels: [],
      titleFa: 'از خریدتان چه تجربه‌ای داشتید؟', titleEn: 'How was your order?',
      bodyFa: 'برای ثبت نظر دربارهٔ خرید، جزئیات سفارش را باز کنید.',
      href: `/dashboard/orders/${row.orderId}`, expiresAt: new Date(delivery.deliveredAt.getTime() + 14 * DAY) }, tx)
    return 1
  })
  return count
}

export async function runStoreNotices(now = new Date()) {
  if (!await isModuleEnabled('store')) return { staff: 0, feedback: 0 }
  return { staff: await notifyStaff(now), feedback: await inviteFeedback(now) }
}
