import type { Prisma } from '@prisma/client'
import { minorToDecimal } from '@/shared/money'
import { source, db, type ServiceActor } from './shared'
import { readAlternatives } from './alternative-state'

export async function readOrderServices(orderId: number, actor: ServiceActor, staff: boolean, tx: Prisma.TransactionClient = db) {
  const order = await source(tx, orderId, actor, staff, false)
  const [charges, cases, codes, alternatives] = await Promise.all([
    tx.orderServiceCharge.findMany({ where: { orderId, alternative: null }, include: { childOrder: { select: { status: true, invoice: { select: { number: true, status: true, totalMinor: true, currency: true } } } } }, orderBy: { id: 'asc' } }),
    tx.orderServiceCase.findMany({ where: { orderId }, orderBy: { id: 'desc' } }),
    tx.productDigitalCode.findMany({ where: { orderId, returnedAt: null }, orderBy: { id: 'asc' }, select: { id: true } }),
    readAlternatives(tx, orderId),
  ])
  const days = order.expertWork?.warrantyDays || 0
  const until = days > 0 && order.productDelivery?.deliveredAt ? new Date(order.productDelivery.deliveredAt.getTime() + days * 86400_000) : null
  return {
    currency: order.currency, delivered: order.productDelivery?.status === 'DELIVERED',
    alternatives,
    charges: charges.map(row => ({ id: row.id, version: row.version, title: row.title, description: row.description, amount: minorToDecimal(row.amountMinor, row.currency), currency: row.currency, status: row.status, paid: row.childOrder?.status === 'PAID' && row.childOrder.invoice?.status === 'PAID' && row.childOrder.invoice.totalMinor === row.amountMinor && row.childOrder.invoice.currency === row.currency, expiresAt: row.expiresAt.toISOString(), invoiceUrl: row.childOrder?.invoice ? `/invoice/${row.childOrder.invoice.number}` : null })),
    warranty: { days, terms: order.expertWork?.warrantyTerms || '', until: until?.toISOString() || null, eligible: !!until && until > new Date() && order.productDelivery?.status === 'DELIVERED' },
    cases: cases.map(row => ({ id: row.id, version: row.version, issueType: row.issueType, description: row.description, status: row.status, codeId: row.codeId, resolution: row.resolution, createdAt: row.createdAt.toISOString() })),
    codes: codes.map((row, i) => ({ id: row.id, label: `کد تحویل‌شده ${i + 1}` })),
  }
}
