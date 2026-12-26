import type { TranslationLocale } from '@/i18n/publication-languages'
import { customerOrderJourneyCopy } from './customer-order-journey-copy'
import { RETURN_KIND_LABEL } from './returns'

type ReturnRequest = { status: string; kind?: string; kindLabel: string; statusLabel: string }
type JourneyInput = {
  payment: string
  fulfilment: string
  pickup?: string
  shipment?: { status: string; packages: readonly { status: string }[] }
  returns?: { requests: readonly ReturnRequest[]; eligibility: { return: boolean; cancel: boolean } }
}

const moving = new Set(['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'])
type JourneyCopy = ReturnType<typeof customerOrderJourneyCopy>
const returnStatusKey = { REQUESTED: 'requested', APPROVED: 'approved', REJECTED: 'rejected', WITHDRAWN: 'withdrawn' } as const
const refundStatusKeys = ['refundedCash', 'refundedCard', 'refundedWallet'] as const
const originalCopy = customerOrderJourneyCopy('fa')

function translatedReturn(request: ReturnRequest, copy: JourneyCopy) {
  const kind = request.kind
    ?? (request.kindLabel === RETURN_KIND_LABEL.CANCEL ? 'CANCEL' : request.kindLabel === RETURN_KIND_LABEL.RETURN ? 'RETURN' : undefined)
  const label = kind === 'CANCEL' ? copy.cancelKind : kind === 'RETURN' ? copy.returnKind : request.kindLabel
  const status = request.status === 'REFUNDED'
    ? refundStatusKeys.find(key => request.statusLabel === originalCopy[key]) ?? 'refunded'
    : Object.hasOwn(returnStatusKey, request.status) ? returnStatusKey[request.status as keyof typeof returnStatusKey] : undefined
  return `${label} · ${status ? copy[status] : request.statusLabel}`
}

export function customerOrderJourney(input: JourneyInput, locale: 'fa' | TranslationLocale = 'fa') {
  const { payment, fulfilment, pickup, shipment, returns } = input
  const copy = locale === 'fa' ? originalCopy : customerOrderJourneyCopy(locale)
  const packages = shipment?.packages.filter(parcel => parcel.status !== 'CANCELLED') ?? []
  const paid = payment === 'PAID'
  const closed = (!paid && payment !== 'PENDING') || fulfilment === 'CANCELLED'
  const inMotion = packages.some(parcel => moving.has(parcel.status)) || !!shipment && moving.has(shipment.status) || fulfilment === 'SHIPPED'
  const delivered = pickup === 'COLLECTED' || (packages.length
    ? packages.every(parcel => parcel.status === 'DELIVERED')
    : shipment?.status === 'DELIVERED' || fulfilment === 'DELIVERED')
  const partial = packages.some(parcel => parcel.status === 'DELIVERED') && !delivered
  const returned = shipment?.status === 'RETURNED' || fulfilment === 'RETURNED'
  const prepared = delivered || partial || inMotion || fulfilment === 'PACKED' || pickup === 'READY' || shipment?.status === 'READY'
  const request = returns?.requests.find(item => item.status === 'REQUESTED' || item.status === 'APPROVED') ?? returns?.requests[0]
  const activeRequest = request?.status === 'REQUESTED' || request?.status === 'APPROVED'
  const returnStatus = request
    ? locale === 'fa' ? `${request.kindLabel} · ${request.statusLabel}` : translatedReturn(request, copy)
    : returned ? copy.parcelReturned : copy.noRequest

  const steps = [
    { label: copy.payment, status: payment === 'REFUNDED' ? copy.refunded : paid ? copy.paid : closed ? copy.cancelled : copy.awaitPayment },
    { label: copy.preparation, status: closed ? copy.closed : prepared ? copy.prepared : paid ? fulfilment === 'PROCESSING' ? copy.preparing : copy.prepareQueue : copy.afterPayment },
    { label: pickup ? copy.collection : copy.shipping, status: pickup ? pickup === 'READY' ? copy.readyPickup : delivered ? copy.collected : copy.awaitPreparation
      : returned ? copy.toSender : delivered ? copy.shipped : partial ? copy.multiplePackages : inMotion ? copy.inTransit : closed ? copy.closed : copy.awaitShipping },
    { label: copy.delivery, status: returned ? copy.parcelReturned : delivered ? copy.delivered : partial ? copy.partDelivered : closed ? copy.closed : copy.awaitDelivery },
    { label: copy.returns, status: returnStatus },
  ]

  const journey = (next: string, action = '', actionLabel = '') => ({ title: copy.title, steps, next, action, actionLabel })
  if (activeRequest) return journey(copy.requestNext, '#order-returns', copy.viewRequest)
  if (closed) return journey(copy.closedNext, request ? '#order-returns' : '', copy.viewResult)
  if (!paid) return journey(copy.paymentNext, '#order-payment', copy.viewPayment)
  if (returned) return journey(copy.returnedNext, shipment && shipment.status !== 'CANCELLED' ? '#order-shipment' : '', copy.viewShipment)
  if (delivered) return journey(returns?.eligibility.return ? copy.eligibleNext : copy.deliveredNext, returns?.eligibility.return ? '#order-returns' : '', copy.viewReturns)
  if (pickup === 'READY') return journey(copy.pickupNext, '#order-pickup', copy.viewPickupCode)
  if (shipment && shipment.status !== 'CANCELLED') return journey(copy.shipmentNext, '#order-shipment', copy.viewShipment)
  return journey(copy.waitingNext)
}
