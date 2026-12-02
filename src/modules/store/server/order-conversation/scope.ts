import type { Prisma } from '@prisma/client'
import { VIRTUAL_ORDER } from '@/modules/store/server/staff-delivery'

/**
 * Order conversations remain available for the established all-virtual flow.
 * A mixed cart enters the same protected thread only when it has a virtual
 * manual-delivery line (including the legacy unfrozen mode and staff fallback
 * for an empty code pool). This is intentionally not Store's global
 * VIRTUAL_ORDER predicate: physical fulfilment and transition rules keep
 * their existing meaning.
 */
const mixedManualLine: Prisma.OrderLineWhereInput = {
  kind: 'VIRTUAL', sellerStatus: { not: 'CANCELLED' },
  OR: [
    { deliveryMode: 'MANUAL' },
    { deliveryMode: '', product: { is: { digitalMode: 'MANUAL' } } },
    { deliveryMode: 'CODES', product: { is: { codesWhenEmpty: 'STAFF' } } },
    { deliveryMode: '', product: { is: { digitalMode: 'CODES', codesWhenEmpty: 'STAFF' } } },
  ],
}

export const ORDER_CONVERSATION_SCOPE: Prisma.OrderWhereInput = {
  OR: [VIRTUAL_ORDER, { lines: { some: mixedManualLine } }],
}

export const MIXED_ORDER_CONVERSATION_SCOPE: Prisma.OrderWhereInput = {
  lines: { some: { kind: 'PHYSICAL' } },
  AND: [{ lines: { some: mixedManualLine } }],
}

export const ACTIVE_MIXED_CONVERSATION_SCOPE: Prisma.OrderWhereInput = {
  lines: { some: { kind: 'PHYSICAL' } },
  invoice: { is: { status: 'PAID' } },
  productDelivery: { is: { status: { notIn: ['CANCELLED', 'RETURNED'] } } },
  AND: [{ lines: { some: { ...mixedManualLine, delivery: { is: null } } } }],
}

/** Eligible for a new expert assignment or an existing configured work flow. */
export const EXPERT_ASSIGNMENT_SCOPE: Prisma.OrderWhereInput = {
  OR: [
    { AND: [VIRTUAL_ORDER, { productDelivery: { is: { status: { in: ['PENDING', 'PROCESSING'] } } } }] },
    ACTIVE_MIXED_CONVERSATION_SCOPE,
  ],
}

export function isMixedOrder(lines: readonly { kind: string }[]) {
  return lines.some(line => line.kind === 'PHYSICAL')
}

/** Use the virtual line's product for expert routing when the order's legacy
 * productId points at the first (physical) cart item. */
export function expertProductId(order: { productId: number | null; lines: readonly { kind: string; productId?: number | null; deliveryMode?: string; product?: { digitalMode: string; codesWhenEmpty: string } | null }[] }) {
  if (!isMixedOrder(order.lines)) return order.productId
  const virtual = order.lines.filter(line => line.kind === 'VIRTUAL' && line.productId)
  const preferred = virtual.find(line => line.deliveryMode === 'MANUAL' || !line.deliveryMode && line.product?.digitalMode === 'MANUAL')
    || virtual.find(line => line.deliveryMode === 'CODES' && line.product?.codesWhenEmpty === 'STAFF' || !line.deliveryMode && line.product?.digitalMode === 'CODES' && line.product.codesWhenEmpty === 'STAFF')
    || virtual[0]
  return preferred?.productId ?? order.productId
}
