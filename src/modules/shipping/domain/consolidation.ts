import { formatAddress, ShippingError, validateAddress } from './shipping'

export const MAX_CONSOLIDATED_ORDERS = 5
export type ShipmentConsolidationState = 'REQUESTED' | 'WITHDRAWN' | 'REJECTED' | 'ISSUED'
export type ShipmentConsolidationView = {
  id: number
  state: ShipmentConsolidationState
  orderIds: number[]
  shipmentId: number | null
  version: number
  createdAt: string
}
export type ShipmentConsolidationCandidate = { id: number; createdAt: string; productNames: string[] }

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function parse(value: string) {
  try { return object(JSON.parse(value)) } catch { return {} }
}

export function consolidationOrderIds(anchor: number, input: unknown) {
  if (!Array.isArray(input) || input.length < 1 || input.length >= MAX_CONSOLIDATED_ORDERS ||
    input.some(id => !Number.isSafeInteger(id) || id < 1 || id > 2147483647 || id === anchor) ||
    new Set(input).size !== input.length) {
    throw new ShippingError('از یک تا چهار سفارش دیگر را برای ارسال مشترک انتخاب کنید')
  }
  return [anchor, ...input as number[]].sort((a, b) => a - b)
}

export function consolidationDestination(order: {
  currency: string
  meta: string
  productDelivery: { address: string; scheduledDate: string; scheduledSlot: string } | null
  deliveryBooking: { date: string; slotId: string } | null
}) {
  if (!order.productDelivery) return null
  const { address: snapshot, scheduledDate, scheduledSlot } = order.productDelivery
  const meta = parse(order.meta)
  if (meta.physicalDispatch !== undefined) return null
  const shipping = object(meta.shipping)
  if (typeof shipping.carrierId !== 'string' || !shipping.carrierId ||
    !['PREPAID', 'FREE'].includes(String(shipping.paymentMode)) || shipping.collect === true) return null
  try {
    const raw = snapshot ? parse(snapshot) : object(meta.shippingAddress)
    const address = validateAddress({ ...raw, mobile: raw.mobile ?? raw.phone })
    const savedStreet = typeof raw.address === 'string' ? raw.address.replace(/[\u0000-\u001f<>]/g, ' ').trim().replace(/\s+/g, ' ') : ''
    if (savedStreet.length > 650) return null
    const receiver = {
      name: address.recipient, phone: address.mobile, province: address.province, city: address.city,
      address: typeof raw.phone === 'string' ? savedStreet : formatAddress(address),
      postalCode: address.postalCode,
    }
    return {
      carrier: shipping.carrierId,
      address,
      receiver,
      signature: JSON.stringify([shipping.carrierId, order.currency, scheduledDate, scheduledSlot,
        order.deliveryBooking?.date ?? '', order.deliveryBooking?.slotId ?? '', receiver, address.lat, address.lng]),
    }
  } catch (error) {
    if (error instanceof ShippingError) return null
    throw error
  }
}
