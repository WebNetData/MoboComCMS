import { createHash } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { shipmentNotice } from '@/modules/notifications/domain/shipment-notice-copy'
import { lockOrderDispatch } from '@/modules/store/server/packing'
import { consolidationDestination, consolidationOrderIds, type ShipmentConsolidationView } from '@/modules/shipping/domain/consolidation'
import { physicalShippingSubtotal } from '@/modules/shipping/domain/physical-subtotal'
import { ShippingError } from '@/modules/shipping/domain/shipping'
import { checkoutCarrier } from './quotes'

type Tx = Prisma.TransactionClient
type Authorize = (tx: Tx) => Promise<void>
const requestOrder = { orderId: true } as const
const requestInclude = { members: { select: requestOrder, orderBy: { orderId: 'asc' } } } as const
const requestWhere = (orderId: number) => ({ members: { some: { orderId } } })
const closed = () => new ShippingError('درخواست باز ارسال مشترک پیدا نشد', 404, 'CONSOLIDATION_UNAVAILABLE')
const changed = () => new ShippingError('شرایط سفارش‌ها تغییر کرده است. وضعیت ارسال را دوباره بررسی کنید.', 409, 'CONSOLIDATION_CHANGED')
const eligibleStates = ['PENDING', 'PROCESSING', 'PACKED']
const eligible = {
  saleSource: 'ONLINE', status: 'PAID', invoice: { status: 'PAID' }, shipment: null, pickup: null,
  productDelivery: { status: { in: eligibleStates } }, returns: { none: { status: { in: ['REQUESTED', 'APPROVED', 'REFUNDED'] } } },
  deliveryChanges: { none: { status: 'REQUESTED' } },
  lines: { some: { kind: 'PHYSICAL' }, every: { kind: 'PHYSICAL', sellerId: null, productId: { not: null }, sellerStatus: { not: 'CANCELLED' } } },
} satisfies Prisma.OrderWhereInput
const orderView = {
  id: true, userId: true, createdAt: true, meta: true, currency: true,
  productDelivery: { select: { address: true, scheduledDate: true, scheduledSlot: true } },
  deliveryBooking: { select: { date: true, slotId: true } },
  lines: { select: { productId: true, quantity: true, kind: true, name: true, totalMinor: true }, orderBy: { line: 'asc' } },
} as const

type Candidate = Prisma.OrderGetPayload<{ select: typeof orderView }>
type Group = Prisma.ShipmentConsolidationGetPayload<{ include: typeof requestInclude }>
const groupView = (group: Group): ShipmentConsolidationView => ({
  id: group.id, state: group.state as ShipmentConsolidationView['state'], orderIds: group.members.map(member => member.orderId),
  shipmentId: group.shipmentId, version: group.version, createdAt: group.createdAt.toISOString(),
})
const activeMember = { closedAt: null } as const

export async function listConsolidationRequests(orderId: number, buyerId?: number) {
  const rows = await db.shipmentConsolidation.findMany({
    where: { ...requestWhere(orderId), ...(buyerId !== undefined && { buyerId }) },
    include: requestInclude, orderBy: { id: 'desc' }, take: 10,
  })
  return rows.map(groupView)
}

export async function customerConsolidation(orderId: number, buyerId: number) {
  const [requests, anchor] = await Promise.all([
    listConsolidationRequests(orderId, buyerId),
    db.order.findFirst({ where: { ...eligible, id: orderId, userId: buyerId, shipmentMemberships: { none: activeMember } }, select: orderView }),
  ])
  const destination = anchor && consolidationDestination(anchor)
  if (!destination) return { requests, candidates: [] }
  const sameBuyer = await db.order.findMany({
    where: { ...eligible, id: { not: orderId }, userId: buyerId, shipmentMemberships: { none: activeMember } },
    select: orderView, orderBy: { id: 'desc' }, take: 75,
  })
  const candidates = sameBuyer.filter(row => consolidationDestination(row)?.signature === destination.signature).map(row => ({
    id: row.id, createdAt: row.createdAt.toISOString(), productNames: row.lines.slice(0, 3).map(line => line.name),
  }))
  return { requests, candidates }
}

async function lockOrders(tx: Tx, ids: number[]) {
  for (const id of ids) await lockOrderDispatch(tx, id)
}

function paidAmount(order: Candidate, field: 'discountMinor' | 'shippingMinor') {
  const meta = JSON.parse(order.meta) as Record<string, unknown>
  const input = String(meta[field] ?? '0')
  if (!/^\d{1,20}$/.test(input)) throw changed()
  return BigInt(input)
}

async function currentGroup(tx: Tx, ids: number[], buyerId: number) {
  const rows = await tx.order.findMany({ where: { ...eligible, id: { in: ids }, userId: buyerId }, select: orderView, orderBy: { id: 'asc' } })
  if (rows.length !== ids.length) throw changed()
  const destination = consolidationDestination(rows[0])
  if (!destination || rows.some(row => consolidationDestination(row)?.signature !== destination.signature)) throw changed()
  const quote = await checkoutCarrier({
    carrierId: destination.carrier,
    lines: rows.flatMap(row => row.lines),
    dest: destination.address,
    itemMinor: rows.reduce((total, row) => total + physicalShippingSubtotal(row.lines, paidAmount(row, 'discountMinor')), 0n),
    currency: rows[0].currency,
  }, tx)
  if (!quote || quote.collect || quote.carrierId !== destination.carrier) throw changed()
  const destinationDigest: string = createHash('sha256').update(destination.signature).digest('hex')
  return { rows, destination, destinationDigest, weightGrams: quote.weightGrams,
    paidFreightMinor: rows.reduce((total, row) => total + paidAmount(row, 'shippingMinor'), 0n),
  }
}

export async function requestShipmentConsolidation(orderId: number, buyerId: number, raw: Record<string, unknown>, authorize: Authorize) {
  const ids = consolidationOrderIds(orderId, raw.orderIds)
  const requestKey = typeof raw.requestKey === 'string' ? raw.requestKey : ''
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(requestKey) || raw.acknowledge !== true) {
    throw new ShippingError('شرایط ارسال مشترک را تأیید کنید')
  }
  return db.$transaction(async tx => {
    if (await tx.order.count({ where: { id: { in: ids }, userId: buyerId } }) !== ids.length) throw changed()
    await lockOrders(tx, ids)
    await authorize(tx)
    const previous = await tx.shipmentConsolidation.findUnique({ where: { requestKey }, include: requestInclude })
    if (previous) {
      if (previous.buyerId !== buyerId || previous.members.length !== ids.length || previous.members.some((member, index) => member.orderId !== ids[index])) throw changed()
      return groupView(previous)
    }
    if (await tx.shipmentConsolidationMember.count({ where: { orderId: { in: ids }, ...activeMember } })) throw changed()
    const match = await currentGroup(tx, ids, buyerId)
    const group = await tx.shipmentConsolidation.create({
      data: { buyerId, requestKey, destinationDigest: match.destinationDigest, members: { create: ids.map(id => ({ orderId: id })) } }, include: requestInclude,
    })
    await tx.orderEvent.createMany({
      data: ids.map(id => ({ orderId: id, status: 'SHIPMENT_CONSOLIDATION_REQUESTED', note: 'درخواست ارسال مشترک برای بررسی فروشگاه ثبت شد.', visible: true, actorId: buyerId })),
    })
    return groupView(group)
  })
}

export async function closeShipmentConsolidation(input: { orderId: number; groupId: number; version: number; actorId: number; role: 'buyer' | 'manager'; authorize: Authorize; audit?: (tx: Tx) => Promise<unknown> }) {
  const { actorId, groupId, orderId, role } = input
  const where = { id: groupId, ...requestWhere(orderId), ...(role === 'buyer' && { buyerId: actorId }) }
  return db.$transaction(async tx => {
    const group = await tx.shipmentConsolidation.findFirst({ where, include: requestInclude })
    if (!group || !group.buyerId) throw closed()
    const ids = group.members.map(member => member.orderId)
    await lockOrders(tx, ids)
    await input.authorize(tx)
    const state = role === 'buyer' ? 'WITHDRAWN' : 'REJECTED'
    if (group.state === state) return groupView(group)
    const now = new Date()
    const claim = await tx.shipmentConsolidation.updateMany({ where: { ...where, state: 'REQUESTED', version: input.version }, data: { state, version: { increment: 1 }, closedAt: now } })
    if (claim.count !== 1) throw changed()
    await tx.shipmentConsolidationMember.updateMany({ where: { consolidationId: group.id, ...activeMember }, data: { closedAt: now } })
    const note = role === 'buyer' ? 'درخواست ارسال مشترک پس گرفته شد.' : shipmentNotice.declined[1]
    await tx.orderEvent.createMany({
      data: ids.map(id => ({ orderId: id, status: `SHIPMENT_CONSOLIDATION_${state}`, note, visible: true, actorId })),
    })
    if (role === 'manager') await createInboxEvent({
      userId: group.buyerId, kind: shipmentNotice.kind, dedupeKey: `shipping:consolidation:${group.id}:rejected`,
      titleEn: 'Consolidated shipment request declined', titleFa: shipmentNotice.declined[0],
      bodyFa: note, bodyEn: 'The store declined your request to ship these orders together.',
      href: `/dashboard/orders/${orderId}`, channels: [],
    }, tx)
    await input.audit?.(tx)
    return groupView(await tx.shipmentConsolidation.findUniqueOrThrow({ where: { id: group.id }, include: requestInclude }))
  })
}

export async function claimConsolidation(tx: Tx, orderId: number, groupId: number, version: number) {
  const group = await tx.shipmentConsolidation.findFirst({ where: { id: groupId, state: 'REQUESTED', ...requestWhere(orderId) }, include: requestInclude })
  if (!group?.buyerId) throw closed()
  const ids = group.members.map(member => member.orderId)
  await lockOrders(tx, ids)
  const active = await tx.shipmentConsolidation.findFirst({ where: { id: groupId, state: 'REQUESTED', version }, select: { id: true } })
  if (!active) throw changed()
  const current = await currentGroup(tx, ids, group.buyerId)
  if (current.destinationDigest !== group.destinationDigest) throw changed()
  return { group, ids, ...current }
}

export async function publishConsolidation(tx: Tx, groupId: number, version: number, shipmentId: number) {
  const claim = await tx.shipmentConsolidation.updateMany({
    where: { id: groupId, version, state: 'REQUESTED', shipmentId: null },
    data: { state: 'ISSUED', version: { increment: 1 }, shipmentId, closedAt: new Date() },
  })
  if (claim.count !== 1) throw changed()
}

export async function lockShipmentOrders(tx: Tx, shipment: { id: number; orderId: number }) {
  const group = await tx.shipmentConsolidation.findUnique({ where: { shipmentId: shipment.id }, include: requestInclude })
  const ids = group ? group.members.map(member => member.orderId) : [shipment.orderId]
  await lockOrders(tx, ids)
  return ids
}
