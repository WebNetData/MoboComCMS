import { db } from '@/platform/database/prisma'
import { customerOrderLineDeliveries } from '@/modules/store/server/line-delivery'

const PAGE_SIZE = 20
const SCAN_SIZE = 100
export type VirtualPurchaseFilters = { q?: string; status?: string; type?: string; cursor?: string }

const stateOf = (delivery: Awaited<ReturnType<typeof customerOrderLineDeliveries>>[number]) => delivery.canAccess ? 'available'
  : delivery.status === 'EXPIRED' || (delivery.expiresAt && Date.parse(delivery.expiresAt) <= Date.now()) ? 'expired'
  : ['REVOKED', 'REFUNDED', 'RETURNED', 'CANCELLED', 'UNAVAILABLE'].includes(delivery.status) ? 'revoked' : 'pending'

/** Lists safe purchase summaries. Secret delivery data is deliberately omitted here. */
export async function listVirtualPurchases(userId: number, filters: VirtualPurchaseFilters = {}) {
  const q = String(filters.q || '').trim().slice(0, 100)
  const status = ['available', 'expired', 'revoked', 'pending'].includes(String(filters.status)) ? String(filters.status) : ''
  const type = ['FILES', 'CODES', 'MANUAL'].includes(String(filters.type)) ? String(filters.type) : ''
  const legacyPhase = filters.cursor?.startsWith('legacy:') === true
  const legacyCursor = legacyPhase ? Number(filters.cursor!.slice(7)) : 0
  const cursorId = legacyPhase ? 0 : Number(filters.cursor || '')
  if (filters.cursor && (legacyPhase ? !Number.isSafeInteger(legacyCursor) || legacyCursor < 0 : !Number.isSafeInteger(cursorId) || cursorId < 1)) throw new Error('Invalid purchase cursor')
  const legacyWhere = {
    userId, productId: { not: null }, status: { in: ['PAID', 'RETURNED', 'REFUNDED'] }, invoice: { is: { status: { in: ['PAID', 'REFUNDED'] } } }, lines: { none: {} },
    product: { is: { kind: 'VIRTUAL', digitalMode: { in: ['FILES', 'CODES', 'MANUAL'] }, ...(q ? { name: { contains: q, mode: 'insensitive' as const } } : {}) } },
    ...(type ? { product: { is: { kind: 'VIRTUAL', digitalMode: type, ...(q ? { name: { contains: q, mode: 'insensitive' as const } } : {}) } } } : {}),
    ...(status === 'available' ? { status: 'PAID', productDelivery: { is: { status: 'DELIVERED' } } } : {}),
    ...(status === 'pending' ? { status: 'PAID', productDelivery: { is: { status: { notIn: ['DELIVERED', 'CANCELLED', 'RETURNED'] } } } } : {}),
    ...(status === 'revoked' ? { OR: [{ status: { not: 'PAID' } }, { productDelivery: { is: { status: { in: ['CANCELLED', 'RETURNED'] } } } }] } : {}),
  }
  const where = {
    order: { userId, status: { in: ['PAID', 'RETURNED', 'REFUNDED'] }, invoice: { is: { status: { in: ['PAID', 'REFUNDED'] } } }, productId: { not: null } },
    kind: { in: ['VIRTUAL', 'DIGITAL', 'SERVICE'] },
    ...((q || type) ? { AND: [
      ...(q ? [{ OR: [{ name: { contains: q, mode: 'insensitive' as const } }, { variantName: { contains: q, mode: 'insensitive' as const } }] }] : []),
      ...(type ? [{ OR: [{ deliveryMode: type }, { deliveryMode: '', product: { is: { digitalMode: type } } }] }] : []),
    ] } : {}),
  }
  const rows = legacyPhase ? [] : await db.orderLine.findMany({
    where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: SCAN_SIZE,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
    select: { id: true, line: true, orderId: true, productId: true, name: true, variantName: true, image: true, quantity: true, kind: true, createdAt: true },
  })
  const deliveries = new Map<number, Awaited<ReturnType<typeof customerOrderLineDeliveries>>[number]>()
  for (const orderId of [...new Set(rows.map(row => row.orderId))]) {
    for (const item of await customerOrderLineDeliveries(userId, orderId, false)) deliveries.set(item.lineId, item)
  }
  const found = rows.flatMap(row => {
    const delivery = deliveries.get(row.id)
    if (!delivery || (type && delivery.mode !== type)) return []
    const state = stateOf(delivery)
    if (status && status !== state) return []
    return [{ id: row.id, line: row.line, orderId: row.orderId, productId: row.productId, name: row.name, accountLabel: delivery.accountLabel, variantName: row.variantName, image: row.image,
      quantity: row.quantity, kind: row.kind, mode: delivery.mode, status: state, statusLabel: delivery.statusLabel, canAccess: delivery.canAccess,
      deliveredAt: delivery.deliveredAt, expiresAt: delivery.expiresAt, purchaseInfo: delivery.purchaseInfo, createdAt: row.createdAt.toISOString(),
      orderHref: delivery.orderHref, supportHref: delivery.supportHref, legacyShared: delivery.legacyShared, legacy: false }]
  })
  const items = found.slice(0, PAGE_SIZE)
  const modernCursor = rows.length === SCAN_SIZE
    ? String(found.length >= PAGE_SIZE ? items[items.length - 1].id : rows[rows.length - 1].id)
    : found.length > PAGE_SIZE ? String(items[items.length - 1].id) : null
  if (!legacyPhase) {
    const legacyExists = !modernCursor && status !== 'expired' ? await db.order.findFirst({ where: legacyWhere, select: { id: true } }) : null
    const nextCursor = modernCursor || (legacyExists ? 'legacy:0' : null)
    return { items, nextCursor, hasMore: nextCursor !== null }
  }

  // Pre-line orders remain discoverable as order history entries, without inventing line or secret data.
  const legacyRows = await db.order.findMany({
    where: legacyWhere,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: SCAN_SIZE,
    ...(legacyCursor > 0 ? { cursor: { id: legacyCursor }, skip: 1 } : {}),
    select: { id: true, productId: true, status: true, createdAt: true, productDelivery: { select: { status: true, deliveredAt: true } }, product: { select: { name: true, image: true, digitalMode: true } } },
  })
  const legacyFound = legacyRows.filter(row => !type || row.product?.digitalMode === type).map(row => ({
    id: -row.id, line: 0, orderId: row.id, productId: row.productId, name: row.product?.name || 'Store purchase', variantName: '', image: row.product?.image || '', quantity: 1,
    kind: 'VIRTUAL', mode: row.product?.digitalMode || 'MANUAL', status: row.status !== 'PAID' || ['CANCELLED', 'RETURNED'].includes(row.productDelivery?.status || '') ? 'revoked' : row.productDelivery?.status === 'DELIVERED' ? 'available' : 'pending', statusLabel: row.productDelivery?.status || row.status,
    canAccess: false, deliveredAt: row.productDelivery?.deliveredAt?.toISOString() || null, expiresAt: null, purchaseInfo: null, createdAt: row.createdAt.toISOString(),
    orderHref: `/dashboard/orders/${row.id}`, supportHref: `/dashboard/orders/${row.id}#order-conversation`, legacyShared: false, legacy: true,
  })).filter(item => !status || status === item.status)
  const legacy = legacyFound.slice(0, PAGE_SIZE)
  const legacyNext = legacyRows.length === SCAN_SIZE
    ? `legacy:${legacyFound.length >= PAGE_SIZE ? legacy[legacy.length - 1].orderId : legacyRows[legacyRows.length - 1].id}`
    : legacyFound.length > PAGE_SIZE ? `legacy:${legacy[legacy.length - 1].orderId}` : null
  return { items: legacy, nextCursor: legacyNext, hasMore: legacyNext !== null }
}
