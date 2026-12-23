import { db } from '@/platform/database/prisma'
import type { Prisma } from '@prisma/client'
import { assertOrderDispatchReady, lockOrderDispatch } from '@/modules/store/server/packing'
import { logEvent } from '@/platform/observability/logger'
import { readJsonSetting } from '@/modules/settings/server'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { shipmentNotice } from '@/modules/notifications/domain/shipment-notice-copy'
import { requirePerm } from '@/modules/identity/server/access'
import { normalizeCurrency } from '@/shared/money'
import { canMoveTo } from '@/modules/store/domain/store'
import { transitionOrder } from '@/modules/store/server/orders'
import { ShippingError } from '@/modules/shipping/domain/shipping'
import { readReadyFirstDispatch } from '@/modules/shipping/domain/physical-dispatch-plan'
import {
  cleanTrackingCode, isShipmentStatus, nextShipmentStatuses,
  rialToMinor, waybillNumber, type CarrierSettings, type ShipmentStatus,
} from '@/modules/shipping/domain/carriers'


import { getCarrierSettings } from './settings'

import { linesWeight } from './quotes'
import { parcelDrafts, auditShipment, syncShipmentOrders, type ShipmentAudit } from './parcels'
import { claimConsolidation, lockShipmentOrders, publishConsolidation } from './consolidation'
import { orderDispatchPlan } from '@/modules/shipping/server/dispatch-plan'
const parse = (raw: string | null | undefined): Record<string, unknown> => { try { return JSON.parse(raw || '{}') } catch { return {} } }
const str = (raw: unknown) => typeof raw === 'string' ? raw : ''
async function senderProfile(settings: CarrierSettings) {
  const [profile, site] = await Promise.all([readJsonSetting('billing.invoice-profile.v1').catch(() => undefined), db.setting.findUnique({ where: { key: 'brandName' } }).catch(() => null)])
  const raw = (profile || {}) as Record<string, unknown>
  return {
    name: str(raw.sellerName) || site?.value || 'فروشگاه', phone: str(raw.phone), province: str(raw.province) || settings.originProvince,
    city: str(raw.city) || settings.originCity, address: str(raw.address), postalCode: str(raw.postalCode),
  }
}

type ShipmentInput = { orderId: number; carrier?: unknown; trackingCode?: unknown; weightGrams?: unknown; parcels?: unknown; packages?: unknown; costRial?: unknown; note?: unknown; actorId: number; audit?: ShipmentAudit; consolidation?: { id: number; version: number } }
async function writeWaybill(tx: Prisma.TransactionClient, data: Omit<Prisma.ShipmentUncheckedCreateInput, 'waybill'>, actorId: number) {
  const created = await tx.shipment.create({ data: { ...data, waybill: `tmp-${data.orderId}-${Date.now()}` } })
  const waybill = waybillNumber(created.id, created.createdAt)
  await tx.shipmentEvent.create({ data: {
    shipmentId: created.id, status: 'READY', note: `بارنامه ${waybill} با ${created.carrierName} صادر شد`, actorId,
  } })
  const changed = await tx.shipment.updateMany({ where: { id: created.id, status: 'READY', waybill: created.waybill }, data: { waybill } })
  if (changed.count !== 1) throw new ShippingError('بارنامه هم‌زمان تغییر کرد', 409, 'CONFLICT')
  return tx.shipment.findUniqueOrThrow({ where: { id: created.id } })
}

async function createConsolidatedShipment(input: ShipmentInput, selection: NonNullable<ShipmentInput['consolidation']>) {
  const sender = await senderProfile(await getCarrierSettings())
  return db.$transaction(async tx => {
    const prepared = await claimConsolidation(tx, input.orderId, selection.id, selection.version)
    if (input.audit && (await requirePerm(input.audit.req, 'orders.manage', tx))?.id !== input.actorId) throw new ShippingError('دسترسی فعلی کافی نیست', 403)
    const { ids, destination, rows } = prepared
    for (const id of ids) await assertOrderDispatchReady(tx, id)
    const settings = await getCarrierSettings(tx)
    const carrier = settings.carriers.find(row => row.enabled && row.id === destination.carrier)
    if (!carrier) throw new ShippingError('روش ارسال انتخابی دیگر در دسترس نیست', 409)
    const trackingCode = cleanTrackingCode(input.trackingCode)
    const count = Math.max(1, Math.min(50, Math.round(Number(input.parcels)) || 1))
    const packages = parcelDrafts(input.packages, count, carrier, trackingCode, settings)
    if (packages.some(row => row.carrier !== carrier.id)) throw new ShippingError('بسته‌های ارسال مشترک باید با شرکت حمل انتخاب‌شده ارسال شوند')
    const currency = normalizeCurrency(rows[0].currency, 'IRT')
    const costMinor = Math.round(Number(input.costRial)) > 0 ? rialToMinor(Math.round(Number(input.costRial)), currency) ?? 0n : 0n
    const shipment = await writeWaybill(tx, {
      orderId: ids[0], carrier: carrier.id, carrierName: carrier.name, trackingCode: packages[0].trackingCode,
      weightGrams: prepared.weightGrams, parcels: packages.length, packages: { create: packages }, feeMinor: prepared.paidFreightMinor,
      costMinor, currency, sender: JSON.stringify(sender), receiver: JSON.stringify(destination.receiver),
      note: String(input.note ?? '').replace(/[<>]/g, '').trim().slice(0, 500), createdBy: input.actorId,
    }, input.actorId)
    await publishConsolidation(tx, selection.id, selection.version, shipment.id)
    for (const id of ids) {
      const delivery = await tx.productDelivery.findUniqueOrThrow({ where: { orderId: id } })
      if (canMoveTo(delivery.status, 'PACKED')) await transitionOrder({
        orderId: id, to: 'PACKED', actorId: input.actorId, trackingCode: shipment.trackingCode || shipment.waybill, notify: false,
      }, tx)
      await tx.orderEvent.create({ data: { orderId: id, status: 'SHIPMENT_CONSOLIDATED', note: 'بارنامهٔ مشترک صادر شد.', visible: true, actorId: input.actorId } })
    }
    await auditShipment(tx, input.audit, 'waybill.consolidated', shipment.id, { orderIds: ids, carrier: carrier.id, packages: packages.length })
    if (prepared.group.buyerId !== null) await createInboxEvent({
      userId: prepared.group.buyerId, kind: 'SHIPMENT_TRACKING', dedupeKey: `shipping:consolidation:${prepared.group.id}:issued`,
      titleEn: 'Consolidated waybill ready', titleFa: shipmentNotice.shared[0],
      bodyFa: shipmentNotice.shared[1], bodyEn: 'Shared tracking is available on your orders page.',
      href: `/dashboard/orders/${ids[0]}`, channels: [],
    }, tx)
    return shipment
  })
}

/** Issue a waybill for a paid physical order or an explicitly selected group. */
export async function createShipment(input: ShipmentInput) {
  if (input.consolidation) return createConsolidatedShipment(input, input.consolidation)
  const order = await db.order.findFirst({
    where: { id: input.orderId, productId: { not: null } },
    include: { lines: { orderBy: { line: 'asc' }, select: { productId: true, quantity: true, kind: true, line: true, sellerId: true, purchaseInfo: true } }, productDelivery: { select: { status: true, address: true } }, shipment: { select: { id: true } } },
  })
  if (!order || order.status !== 'PAID') throw new ShippingError('سفارش پرداخت‌شده پیدا نشد', 404, 'ORDER_NOT_FOUND')
  if (order.shipment) throw new ShippingError('برای این سفارش قبلاً بارنامه صادر شده است', 409, 'SHIPMENT_EXISTS')
  if (!order.lines.some((line) => line.kind === 'PHYSICAL')) throw new ShippingError('این سفارش کالای فیزیکی ندارد', 409, 'NOT_PHYSICAL')
  if (['CANCELLED', 'RETURNED', 'DELIVERED'].includes(order.productDelivery?.status || '')) throw new ShippingError('این سفارش بسته شده است', 409, 'ORDER_CLOSED')

  const settings = await getCarrierSettings()
  const meta = parse(order.meta)
  const shipping = (meta.shipping && typeof meta.shipping === 'object' ? meta.shipping : {}) as Record<string, unknown>
  const dispatch = readReadyFirstDispatch(order.meta, order.lines)
  const carrierId = String(input.carrier || shipping.carrierId || settings.carriers.find((item) => item.enabled)?.id || '')
  const carrier = settings.carriers.find((item) => item.id === carrierId)
  if (!carrier) throw new ShippingError('شرکت حمل را انتخاب کنید')
  if (dispatch && (!carrier.enabled || carrier.id !== shipping.carrierId || carrier.pricing === 'collect' || carrier.scheduled)) {
    throw new ShippingError('روش ارسال ثبت‌شده برای دو بستهٔ سفارش در دسترس نیست', 409, 'DISPATCH_CARRIER_CHANGED')
  }
  const address = order.productDelivery?.address ? parse(order.productDelivery.address) : parse(JSON.stringify(meta.shippingAddress || {}))
  const receiver = { name: str(address.recipient), phone: str(address.phone), province: str(address.province), city: str(address.city), address: str(address.address), postalCode: str(address.postalCode) }
  const weight = Math.round(Number(input.weightGrams)) > 0 ? Math.min(1_000_000, Math.round(Number(input.weightGrams))) : Number(shipping.weightGrams) || await linesWeight(order.lines, settings)
  const parcels = Math.max(1, Math.min(50, Math.round(Number(input.parcels)) || 1))
  const currency = normalizeCurrency(order.currency, 'IRT')
  const cost = Math.round(Number(input.costRial)) > 0 ? rialToMinor(Math.round(Number(input.costRial)), currency) ?? 0n : 0n
  let feeMinor = 0n
  try { feeMinor = BigInt(String(meta.shippingMinor ?? '0')) } catch { feeMinor = 0n }
  const trackingCode = cleanTrackingCode(input.trackingCode)
  const note = String(input.note ?? '').replace(/[<>]/g, '').trim().slice(0, 500)
  const sender = await senderProfile(settings)
  const packages = parcelDrafts(input.packages, dispatch?.groups.length ?? parcels, carrier, trackingCode, settings)
  if (dispatch && (packages.length !== dispatch.groups.length || packages.some(row => row.carrier !== carrier.id))) {
    throw new ShippingError('برای هر گروه خرید یک بسته با روش ارسال ثبت‌شده لازم است')
  }

  const shipment = await db.$transaction(async (tx) => {
    await lockOrderDispatch(tx, order.id)
    if (await tx.shipmentConsolidationMember.findFirst({ where: { orderId: order.id, closedAt: null }, select: { consolidationId: true } })) {
      throw new ShippingError('درخواست ارسال مشترک را تعیین تکلیف کنید', 409, 'CONSOLIDATION_PENDING')
    }
    const currentDispatch = await orderDispatchPlan(tx, order.id)
    if (JSON.stringify(currentDispatch) !== JSON.stringify(dispatch)) throw new ShippingError('ترکیب بسته‌های سفارش تغییر کرده است', 409)
    await assertOrderDispatchReady(tx, order.id, dispatch ? 0 : undefined)
    const current = await tx.order.findFirst({
      where: { id: order.id, ...(dispatch && { invoice: { status: 'PAID' }, returns: { none: { status: { in: ['REQUESTED', 'APPROVED', 'REFUNDED'] } } } }) },
      select: { status: true, productDelivery: { select: { status: true, address: true } } },
    })
    if (current?.status !== 'PAID' || !['PENDING', 'PROCESSING', 'PACKED'].includes(current.productDelivery?.status || '') || current.productDelivery?.address !== order.productDelivery?.address) throw new ShippingError('اطلاعات تحویل هم‌زمان تغییر کرده است؛ سفارش را تازه کنید', 409, 'CONFLICT')
    const created = await writeWaybill(tx, {
      orderId: order.id, carrier: carrier.id, carrierName: carrier.name, trackingCode: packages[0].trackingCode, weightGrams: weight, parcels: packages.length, packages: { create: packages },
      feeMinor, costMinor: cost, currency, sender: JSON.stringify(sender), receiver: JSON.stringify(receiver), note, createdBy: input.actorId,
    }, input.actorId)
    if (!dispatch && canMoveTo(current.productDelivery!.status, 'PACKED')) await transitionOrder({ orderId: order.id, to: 'PACKED', actorId: input.actorId, trackingCode: packages[0].trackingCode || created.waybill, note: `بارنامه ${created.waybill} — ${carrier.name}`, notify: false }, tx)
    if (dispatch && current.productDelivery?.status === 'PENDING') {
      await transitionOrder({ orderId: order.id, to: 'PROCESSING', actorId: input.actorId, notify: false }, tx)
    }
    await auditShipment(tx, input.audit, 'waybill.create', created.id, { orderId: order.id, packages: packages.length, carrier: carrier.id })
    if (order.userId !== null && packages.some(item => item.trackingCode)) await createInboxEvent({
      userId: order.userId, kind: 'SHIPMENT_TRACKING', dedupeKey: `shipment:${created.id}:created`,
      titleEn: 'Package tracking ready', titleFa: shipmentNotice.ready[0],
      bodyFa: shipmentNotice.ready[1],
      bodyEn: 'Find the carrier and tracking number for each package on your order page.',
      href: `/dashboard/orders/${order.id}`,
    }, tx)
    return created
  })
  // The order moves to "packed"; the carrier's tracking code is copied for the existing order views.
  logEvent('info', 'shipment.created', { shipmentId: shipment.id, orderId: order.id, carrier: carrier.id })
  return shipment
}

/** Carrier tracking code, journey step, or cancellation; the order status follows. */
export async function updateShipment(input: { id: number; status?: unknown; trackingCode?: unknown; note?: unknown; location?: unknown; costRial?: unknown; actorId: number; audit?: ShipmentAudit }) {
  const shipment = await db.shipment.findUnique({ where: { id: input.id }, include: { order: { select: { id: true, userId: true, currency: true, productDelivery: { select: { status: true } } } } } })
  if (!shipment) throw new ShippingError('بارنامه پیدا نشد', 404)
  const note = String(input.note ?? '').replace(/[<>]/g, '').trim().slice(0, 500)
  const location = String(input.location ?? '').replace(/[<>]/g, '').trim().slice(0, 80)
  const data: Record<string, unknown> = {}
  const codeChanged = input.trackingCode !== undefined && cleanTrackingCode(input.trackingCode) !== shipment.trackingCode
  if (codeChanged) data.trackingCode = cleanTrackingCode(input.trackingCode)
  if (input.costRial !== undefined && String(input.costRial).trim() !== '') data.costMinor = rialToMinor(Math.max(0, Math.round(Number(input.costRial)) || 0), normalizeCurrency(shipment.currency, 'IRT')) ?? 0n
  let status: ShipmentStatus | null = null
  if (input.status !== undefined && input.status !== shipment.status) {
    if (!isShipmentStatus(input.status) || !nextShipmentStatuses(shipment.status).includes(input.status)) throw new ShippingError('این تغییر وضعیت مجاز نیست', 409, 'BAD_TRANSITION')
    status = input.status
    data.status = status
    if (status === 'PICKED_UP') data.shippedAt = new Date()
    if (status === 'DELIVERED') data.deliveredAt = new Date()
  }
  if (!Object.keys(data).length && !note) return shipment
  const code = (data.trackingCode as string | undefined) ?? shipment.trackingCode
  const orderTarget = status === 'PICKED_UP' || status === 'IN_TRANSIT' || status === 'OUT_FOR_DELIVERY' ? 'SHIPPED' : status === 'DELIVERED' ? 'DELIVERED' : ''
  await db.$transaction(async tx => {
    const ids = await lockShipmentOrders(tx, shipment)
    if (status && status !== 'CANCELLED' && await orderDispatchPlan(tx, shipment.orderId)) {
      throw new ShippingError('وضعیت هر بسته را جداگانه ثبت کنید', 409, 'DISPATCH_PARCEL_REQUIRED')
    }
    const children = await tx.shipmentParcel.findMany({ where: { shipmentId: shipment.id }, orderBy: { position: 'asc' } })
    if (codeChanged && code && children.some(child => child.position !== 1 && child.carrier === children[0]?.carrier && child.trackingCode === code)) throw new ShippingError('این کد برای بسته دیگری ثبت شده است', 409, 'CONFLICT')
    for (const child of children) {
      if (status && status !== child.status && !nextShipmentStatuses(child.status).includes(status)) throw new ShippingError('بسته‌ها وضعیت یکسان ندارند؛ هر بسته را جداگانه به‌روزرسانی کنید', 409, 'BAD_TRANSITION')
      if ((status || codeChanged && child.position === 1) && (await tx.shipmentParcel.updateMany({ where: { id: child.id, version: child.version, status: child.status }, data: { ...(status ? { status, ...(status === 'PICKED_UP' ? { shippedAt: new Date() } : {}), ...(status === 'DELIVERED' ? { deliveredAt: new Date() } : {}) } : {}), ...(codeChanged && child.position === 1 ? { trackingCode: code } : {}), version: { increment: 1 } } })).count !== 1) throw new ShippingError('بسته هم‌زمان تغییر کرد', 409, 'CONFLICT')
    }
    const changed = await tx.shipment.updateMany({ where: { id: shipment.id, status: shipment.status, updatedAt: shipment.updatedAt }, data })
    if (changed.count !== 1) throw new ShippingError('وضعیت بارنامه هم‌زمان تغییر کرد؛ صفحه را تازه کنید', 409, 'CONFLICT')
    await auditShipment(tx, input.audit, 'waybill.update', shipment.id, { status: status || shipment.status, packages: children.length })
    if (status || codeChanged || note) await tx.shipmentEvent.create({ data: { shipmentId: shipment.id, status: status || (codeChanged ? 'CODE' : 'NOTE'), note: note || (codeChanged ? `کد رهگیری ${shipment.carrierName}: ${code}` : ''), location, actorId: input.actorId } })
    const moved = orderTarget && await syncShipmentOrders(tx, shipment, ids, orderTarget, code, input.actorId,
      orderTarget === 'SHIPPED' ? `تحویل ${shipment.carrierName} شد — کد رهگیری ${code || shipment.waybill}` : '')
    if (!moved && codeChanged && code) {
      await tx.productDelivery.updateMany({ where: { orderId: { in: ids } }, data: { trackingCode: code } })
      if (shipment.order.userId !== null) await createInboxEvent({
      userId: shipment.order.userId, kind: 'SHIPMENT_TRACKING', dedupeKey: `shipment:${shipment.id}:code:${code}`,
      titleEn: `Tracking code for order #${shipment.orderId}`, titleFa: `کد رهگیری سفارش ${shipment.orderId.toLocaleString('fa-IR')}`,
      bodyEn: `Tracking number for ${shipment.carrierName}: ${code}`, bodyFa: `${shipment.carrierName}: ${code}`, href: `/dashboard/orders/${shipment.orderId}`,
      }, tx)
    }
  })
  return db.shipment.findUniqueOrThrow({ where: { id: shipment.id } })
}
