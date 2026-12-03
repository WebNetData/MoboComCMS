import type { ShipmentParcel } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { minorToNumber, normalizeCurrency } from '@/shared/money'
import {
  SHIPMENT_LABEL, cleanTrackingCode, isShipmentStatus, nextShipmentStatuses,
  trackingLink, type CarrierSettings, type ShipmentStatus,
} from '@/modules/shipping/domain/carriers'


import { getCarrierSettings } from './settings'
import { FAILED_ATTEMPT, RETRY_PLANNED } from '@/modules/shipping/domain/redelivery'
import { tehranDay } from '@/shared/time/day'
import { readReadyFirstDispatch, type PhysicalDispatchLine } from '@/modules/shipping/domain/physical-dispatch-plan'
import { dispatchOrderSelection } from '@/modules/shipping/server/dispatch-plan'

const parse = (raw: string) => { try { return JSON.parse(raw || '{}') as Record<string, unknown> } catch { return {} } }
const str = (raw: unknown) => typeof raw === 'string' ? raw : ''
const EVENT_LABEL: Record<string,string> = { CODE: 'ثبت کد رهگیری شرکت حمل', NOTE: 'به‌روزرسانی', [FAILED_ATTEMPT]: 'تلاش تحویل ناموفق', [RETRY_PLANNED]: 'مراجعهٔ دوباره برنامه‌ریزی شد' }
type JourneyEvent = { id: number; status: string; note: string; location: string; createdAt: Date; parcelId?: number | null; retryDay?: string | null }

function packageAttempt(parcelId: number, events: JourneyEvent[]) {
  let latestFailure: JourneyEvent | undefined, latestRetry: JourneyEvent | undefined
  for (const event of events) {
    if (event.parcelId !== parcelId) continue
    if (event.status === FAILED_ATTEMPT && (!latestFailure || latestFailure.id < event.id)) latestFailure = event
    if (event.status === RETRY_PLANNED && (!latestRetry || latestRetry.id < event.id)) latestRetry = event
  }
  const retryDay = latestFailure && latestRetry && latestRetry.id > latestFailure.id ? latestRetry.retryDay ?? null : null
  return { reason: latestFailure?.note ?? null, retryDay, canFail: !latestFailure || !!retryDay && retryDay <= tehranDay() }
}

type DispatchOrder = { meta: string; lines: (PhysicalDispatchLine & { name: string; quantity: number })[] }
export function shipmentView(row: { id: number; orderId: number; waybill: string; carrier: string; carrierName: string; trackingCode: string; status: string; weightGrams: number; parcels: number; feeMinor: bigint; costMinor: bigint; currency: string; sender: string; receiver: string; note: string; shippedAt: Date | null; deliveredAt: Date | null; createdAt: Date; packages?: ShipmentParcel[]; events?: JourneyEvent[]; order?: DispatchOrder }, settings: CarrierSettings) {
  const carrier = settings.carriers.find((item) => item.id === row.carrier)
  const currency = normalizeCurrency(row.currency, 'IRT')
  const dispatch = row.order ? readReadyFirstDispatch(row.order.meta, row.order.lines) : null
  return {
    packages: (row.packages || []).map(parcel => {
      const group = dispatch?.groups[parcel.position - 1]
      return { id: parcel.id, position: parcel.position, version: parcel.version, carrier: parcel.carrier, carrierName: parcel.carrierName, trackingCode: parcel.trackingCode, trackingUrl: trackingLink(settings.carriers.find(c => c.id === parcel.carrier)?.trackingUrl || '', parcel.trackingCode), status: parcel.status, statusLabel: group && parcel.status === 'READY' ? 'هنوز ارسال نشده' : SHIPMENT_LABEL[parcel.status as ShipmentStatus] || parcel.status, next: nextShipmentStatuses(parcel.status), shippedAt: parcel.shippedAt, deliveredAt: parcel.deliveredAt, ...(row.events && { attempt: packageAttempt(parcel.id, row.events) }),
        ...(group && { dispatch: { estimatedReadyOn: group.estimatedReadyOn,
          items: row.order?.lines.filter(line => group.lines.includes(line.line)).map(({ name, quantity }) => ({ name, quantity })) ?? [],
        } }),
      }
    }),
    id: row.id, orderId: row.orderId, waybill: row.waybill, carrier: row.carrier, carrierName: row.carrierName || carrier?.name || row.carrier,
    trackingCode: row.trackingCode, trackingUrl: trackingLink(carrier?.trackingUrl || '', row.trackingCode),
    status: row.status, statusLabel: SHIPMENT_LABEL[row.status as ShipmentStatus] || row.status, next: nextShipmentStatuses(row.status),
    weightGrams: row.weightGrams, parcels: row.parcels, fee: minorToNumber(row.feeMinor, currency), cost: minorToNumber(row.costMinor, currency), currency,
    sender: parse(row.sender), receiver: parse(row.receiver), note: row.note, shippedAt: row.shippedAt, deliveredAt: row.deliveredAt, createdAt: row.createdAt,
    events: (row.events || []).map((event) => ({ id: event.id, status: event.status, label: EVENT_LABEL[event.status] || SHIPMENT_LABEL[event.status as ShipmentStatus] || event.status, note: event.note, location: event.location, createdAt: event.createdAt, retryDay: event.retryDay ?? null })),
  }
}
export type ShipmentView = ReturnType<typeof shipmentView>

export async function adminShipment(id: number) {
  const [row, settings] = await Promise.all([db.shipment.findUnique({ where: { id }, include: { order: { select: dispatchOrderSelection }, events: { orderBy: { createdAt: 'asc' } }, packages: { orderBy: { position: 'asc' } } } }), getCarrierSettings()])
  return row ? shipmentView(row, settings) : null
}

export async function orderShipment(orderId: number, buyerId?: number) {
  const [row, settings] = await Promise.all([db.shipment.findFirst({
    where: { OR: [
      { orderId, ...(buyerId !== undefined && { order: { userId: buyerId } }) },
      { consolidation: {
        state: 'ISSUED', ...(buyerId !== undefined && { buyerId }),
        members: { some: { orderId, ...(buyerId !== undefined && { order: { userId: buyerId } }) } },
      } },
    ] },
    include: { order: { select: dispatchOrderSelection }, events: { orderBy: { createdAt: 'asc' } }, packages: { orderBy: { position: 'asc' } } },
  }), getCarrierSettings()])
  return row ? shipmentView(row, settings) : null
}

export async function adminShipments(input: { status?: string; carrier?: string; q?: string; page?: number }) {
  const page = Math.max(1, Math.min(1000, Math.floor(Number(input.page) || 1)))
  const q = String(input.q || '').trim().slice(0, 60)
  const id = Number(q.replace(/^#/, ''))
  const where = {
    ...(input.status && isShipmentStatus(input.status) ? { status: input.status } : input.status === 'open' ? { status: { in: ['READY', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'] } } : {}),
    ...(input.carrier ? { carrier: input.carrier } : {}),
    ...(q ? { OR: [{ waybill: { contains: q.toUpperCase() } }, { trackingCode: { contains: q } }, ...(Number.isSafeInteger(id) && id > 0 ? [{ orderId: id }] : [])] } : {}),
  }
  const [rows, total, settings, counts] = await Promise.all([
    db.shipment.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 30, take: 30 }),
    db.shipment.count({ where }),
    getCarrierSettings(),
    db.shipment.groupBy({ by: ['status'], _count: { _all: true } }),
  ])
  return {
    page, pages: Math.max(1, Math.ceil(total / 30)), total,
    counts: Object.fromEntries(counts.map((row) => [row.status, row._count._all])),
    carriers: settings.carriers.map((carrier) => ({ id: carrier.id, name: carrier.name })),
    rows: rows.map((row) => shipmentView(row, settings)),
  }
}

/** Waybills for label printing (staff). */
export async function shipmentsForLabels(ids: number[]) {
  const [rows, settings] = await Promise.all([db.shipment.findMany({ where: { id: { in: ids.slice(0, 100) } }, orderBy: { id: 'asc' } }), getCarrierSettings()])
  return rows.map((row) => shipmentView(row, settings))
}

/**
 * Public tracking by our waybill or the carrier code: the journey without
 * personal details (city only, no name, phone or street).
 */
export async function publicTracking(raw: unknown) {
  const code = cleanTrackingCode(raw).toUpperCase()
  if (code.length < 6) return null
  const rows = await db.shipment.findMany({ where: { OR: [{ waybill: code }, { trackingCode: cleanTrackingCode(raw) }, { packages: { some: { trackingCode: cleanTrackingCode(raw) } } }] }, take: 2, include: { events: { orderBy: { createdAt: 'asc' } }, packages: { orderBy: { position: 'asc' } } } })
  const row = rows.length === 1 ? rows[0] : null
  if (!row) return null
  const view = shipmentView(row, await getCarrierSettings())
  return {
    packages: view.packages.map(({ attempt: _attempt, dispatch: _dispatch, ...parcel }) => parcel), waybill: view.waybill, carrierName: view.carrierName, trackingCode: view.trackingCode, trackingUrl: view.trackingUrl, status: view.status, statusLabel: view.statusLabel,
    to: str(view.receiver.city), from: str(view.sender.city), createdAt: view.createdAt, shippedAt: view.shippedAt, deliveredAt: view.deliveredAt,
    events: view.events.map(({ id, status, label, createdAt }) => ({ id, status, label, note: '', location: '', createdAt })),
  }
}
