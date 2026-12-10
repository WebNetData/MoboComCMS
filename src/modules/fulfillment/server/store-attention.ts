import { isModuleEnabled } from '@/extensions/server/modules'
import { db } from '@/platform/database/prisma'
import type { NextRequest } from 'next/server'
import { auditAdminStrict } from '@/platform/audit/server'
import { requirePerm, type AuthedUser } from '@/modules/identity/server/access'
import { addOrderNote } from '@/modules/store/server/orders'
import { StoreError } from '@/modules/store/domain/store'
import type { Prisma } from '@prisma/client'

const LIMIT = 50
const DAY = 86_400_000
export type StoreAttentionReason = 'JOB_FAILED' | 'STOCK_RELEASED' | 'AWAITING_CARRIER' | 'CARRIER_EXCEPTION' | 'PREPARATION_PENDING' | 'NO_CONFIRMED_REASON'

export const deliveryAttentionWhere = (now: Date): Prisma.ProductDeliveryWhereInput => ({
  status: { in: ['PENDING', 'PROCESSING', 'PACKED', 'SHIPPED'] }, updatedAt: { lte: new Date(now.getTime() - DAY) },
  order: { status: 'PAID', saleSource: 'ONLINE', invoice: { is: { status: 'PAID' } } },
})

export async function reviewStoreDeliveryAttention(req: NextRequest, actor: AuthedUser, orderId: number, stageAt: Date, outcome: string) {
  const stage = await addOrderNote({ orderId, actorId: actor.id, visible: false, note: 'نتیجهٔ پیگیری تحویل — ' + outcome,
    beforeWrite: async tx => {
      const current = await requirePerm(req, 'orders.manage', tx)
      if (current?.id !== actor.id || !await isModuleEnabled('store', tx)) throw new StoreError('دسترسی پیگیری تغییر کرده است', 403)
      const row = await tx.productDelivery.findFirst({ where: { AND: [deliveryAttentionWhere(new Date()), { orderId, updatedAt: stageAt }] }, select: { orderId: true } })
      if (!row) throw new StoreError('وضعیت تحویل تغییر کرده است. گزارش را تازه کنید.', 409)
    },
    commit: async (tx, event) => {
      await auditAdminStrict({ req, actor, action: 'fulfillment.store_attention.review', targetType: 'order', targetId: orderId,
        metadata: { eventId: event.id, stageAt: stageAt.toISOString() } }, tx)
    },
  })
  return { eventId: stage.id }
}

export async function listStoreDeliveryAttention(now = new Date()) {
  if (!await isModuleEnabled('store')) return { rows: [], hasMore: false }
  const rows = await db.productDelivery.findMany({
    where: deliveryAttentionWhere(now),
    orderBy: [{ updatedAt: 'asc' }, { orderId: 'asc' }], take: LIMIT + 1,
    select: { orderId: true, status: true, updatedAt: true, scheduledDate: true, order: { select: { product: { select: { name: true } } } } },
  })
  const selected = rows.slice(0, LIMIT)
  if (!selected.length) return { rows: [], hasMore: false }
  const orderIds = selected.map(row => row.orderId)
  const [inventory, shipments, jobs] = await Promise.all([
    db.inventoryReservation.findMany({ where: { orderId: { in: orderIds }, finite: true }, select: { orderId: true, status: true, expiresAt: true } }),
    db.shipment.findMany({ where: { orderId: { in: orderIds } }, select: { orderId: true, status: true, updatedAt: true, packages: { select: { status: true } } } }),
    db.fulfillmentJob.findMany({ where: { orderId: { in: orderIds }, kind: 'DELIVER_PRODUCT' }, orderBy: { id: 'desc' }, distinct: ['orderId'], select: { orderId: true, status: true, updatedAt: true } }),
  ])
  return { hasMore: rows.length > LIMIT, rows: selected.map(row => {
    const stock: Record<string, number> = {}
    for (const item of inventory.filter(item => item.orderId === row.orderId)) {
      const state = item.status === 'HELD' && item.expiresAt <= now ? 'EXPIRED' : item.status
      stock[state] = (stock[state] ?? 0) + 1
    }
    const shipment = shipments.find(item => item.orderId === row.orderId)
    const parcels: Record<string, number> = {}
    for (const parcel of shipment?.packages ?? []) parcels[parcel.status] = (parcels[parcel.status] ?? 0) + 1
    const job = jobs.find(item => item.orderId === row.orderId)
    const reason: StoreAttentionReason = job?.status === 'FAILED' ? 'JOB_FAILED'
      : parcels.RETURNED || parcels.CANCELLED || shipment?.status === 'RETURNED' || shipment?.status === 'CANCELLED' ? 'CARRIER_EXCEPTION'
      : stock.EXPIRED || stock.RELEASED ? 'STOCK_RELEASED'
      : parcels.READY || shipment?.status === 'READY' ? 'AWAITING_CARRIER'
      : row.status === 'PENDING' || row.status === 'PROCESSING' ? 'PREPARATION_PENDING'
      : 'NO_CONFIRMED_REASON'
    return { orderId: row.orderId, item: row.order.product?.name || '', stage: row.status, stageAt: row.updatedAt,
      reason, scheduledDate: row.scheduledDate, stock, shipment: shipment ? { status: shipment.status, updatedAt: shipment.updatedAt, parcels } : null, job: job ? { status: job.status, updatedAt: job.updatedAt } : null }
  }) }
}
