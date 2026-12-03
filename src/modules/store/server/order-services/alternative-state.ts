import type { Prisma } from '@prisma/client'
import { minorToDecimal } from '@/shared/money'
import { StoreError } from './shared'

export const alternativeCharge = {
  select: {
    id: true,
    childOrderId: true,
    status: true,
    amountMinor: true,
    currency: true,
    childOrder: {
      select: {
        status: true,
        totalMinor: true,
        currency: true,
        invoice: { select: { number: true, status: true, totalMinor: true, currency: true, walletAppliedMinor: true } },
      },
    },
  },
} satisfies Prisma.StoreOrderAlternative$chargeArgs

type Choice = Prisma.StoreOrderAlternativeGetPayload<{ include: { charge: typeof alternativeCharge } }>
type Tx = Prisma.TransactionClient

export const availableAlternative = (now: Date) => ({ status: 'OFFERED', expiresAt: { gt: now } })

export function alternativeSettlement(choice: Pick<Choice, 'status' | 'amountDeltaMinor' | 'currency' | 'charge'>) {
  if (choice.status !== 'ACCEPTED') return null
  if (choice.amountDeltaMinor === 0n) return 'NONE'
  if (choice.amountDeltaMinor < 0n) return 'WALLET_CREDIT'
  const { charge } = choice
  const child = charge?.childOrder
  const invoice = child?.invoice
  if (!charge || charge.status !== 'ACCEPTED' || charge.amountMinor !== choice.amountDeltaMinor || charge.currency !== choice.currency ||
    !child || child.currency !== choice.currency || child.totalMinor !== choice.amountDeltaMinor ||
    !invoice || invoice.currency !== choice.currency || invoice.totalMinor !== choice.amountDeltaMinor) return 'PAYMENT_REQUIRED'
  if (child.status === 'PAID' && invoice.status === 'PAID') return 'PAID'
  if ((invoice.status === 'VOID' && invoice.walletAppliedMinor === 0n && ['PENDING', 'CANCELLED'].includes(child.status)) ||
    (invoice.status === 'REFUNDED' && child.status === 'REFUNDED')) return 'CLOSED'
  return 'PAYMENT_REQUIRED'
}

export async function alternativeScope(tx: Tx, orderId: number) {
  const order = await tx.order.findFirst({
    where: {
      id: orderId, status: 'PAID', saleSource: 'ONLINE', productId: { not: null }, userId: { not: null },
      user: { is: { status: 'ACTIVE', erasedAt: null } },
      productDelivery: { is: { status: { in: ['PENDING', 'PROCESSING'] } } },
      invoice: { is: { status: 'PAID', kind: 'BILLING' } },
      returns: { none: { status: { in: ['REQUESTED', 'APPROVED', 'REFUNDED'] } } },
      serviceCharges: { none: { alternative: null, OR: [{ status: 'ACCEPTED' }, availableAlternative(new Date())] } },
      deposit: null,
      expressSlot: null,
    },
    select: {
      id: true, productId: true, userId: true, totalMinor: true, currency: true,
      invoice: { select: { userId: true, currency: true, totalMinor: true } },
      lines: { take: 2, select: { id: true, name: true, productId: true, kind: true, quantity: true, sellerId: true, sellerStatus: true, deliveryMode: true, delivery: { select: { id: true } } } },
    },
  })
  const line = order?.lines[0]
  if (!order?.userId || order.totalMinor <= 0n || order.invoice?.userId !== order.userId ||
    order.invoice.currency !== order.currency || order.invoice.totalMinor !== order.totalMinor ||
    !line || order.lines.length !== 1 || line.productId !== order.productId || line.kind !== 'VIRTUAL' ||
    line.quantity !== 1 || line.sellerId !== null || line.sellerStatus === 'CANCELLED' || line.deliveryMode !== 'MANUAL' || line.delivery) return null
  return { ...order, userId: order.userId, line }
}

export async function readAlternatives(tx: Tx, orderId: number) {
  const now = new Date()
  const [scope, options] = await Promise.all([
    alternativeScope(tx, orderId),
    tx.storeOrderAlternative.findMany({
      where: { orderId }, orderBy: { id: 'desc' },
      include: { charge: alternativeCharge, line: { select: { name: true } } },
    }),
  ])
  const original = options[0]
  return {
    eligible: !!scope && !options.some(row => row.status === 'ACCEPTED'),
    originalAmount: scope ? minorToDecimal(scope.totalMinor, scope.currency) : original ? minorToDecimal(original.totalMinor - original.amountDeltaMinor, original.currency) : '',
    originalTitle: scope?.line.name || original?.line.name || '',
    options: options.map(row => {
      const { id, version, title, description, currency } = row
      return {
        id, version, title, description, currency,
        total: minorToDecimal(row.totalMinor, currency),
        difference: minorToDecimal(row.amountDeltaMinor, currency),
        status: row.status === 'OFFERED' && row.expiresAt <= now ? 'EXPIRED' : row.status,
        canAccept: row.status === 'OFFERED' && row.expiresAt > now && !!scope && scope.line.id === row.lineId,
        settlement: alternativeSettlement(row),
        invoiceUrl: row.charge?.childOrder?.invoice ? `/invoice/${row.charge.childOrder.invoice.number}` : null,
        expiresAt: row.expiresAt.toISOString(),
        decidedAt: row.decidedAt?.toISOString() || null,
      }
    }),
  }
}

/** Callers hold the parent Order lock before closing a paid order. */
export async function alternativeChargeBlocksClosing(tx: Tx, orderId: number) {
  const selected = await tx.storeOrderAlternative.findFirst({
    where: { orderId, status: 'ACCEPTED', amountDeltaMinor: { gt: 0n } }, include: { charge: alternativeCharge },
  })
  return !!selected && alternativeSettlement(selected) !== 'CLOSED'
}

export async function assertAlternativesResolved(tx: Tx, orderId: number) {
  const active = await tx.storeOrderAlternative.findFirst({
    where: { orderId, OR: [{ status: 'ACCEPTED' }, availableAlternative(new Date())] }, include: { charge: alternativeCharge },
  })
  if (!active) return
  const settlement = alternativeSettlement(active)
  if (active.status === 'OFFERED' || settlement === 'CLOSED' || settlement === 'PAYMENT_REQUIRED') {
    throw new StoreError('ابتدا انتخاب جایگزین و وضعیت پرداخت آن را مشخص کنید', 409, 'SERVICE_ALTERNATIVE_PENDING')
  }
}

export async function selectedOrderAlternative(tx: Tx, orderId: number) {
  return tx.storeOrderAlternative.findFirst({
    where: { orderId, status: 'ACCEPTED' }, select: { id: true, lineId: true, title: true },
  })
}
