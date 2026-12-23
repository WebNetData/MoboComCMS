import type { Prisma } from '@prisma/client'
import { isModuleEnabled } from '@/extensions/server/modules'
import { db } from '@/platform/database/prisma'
import { currentAdminHasPermission, type AuthedUser } from '@/modules/identity/server/access'
import { isClosedOpportunity, OPEN_OPPORTUNITY_STAGES, type OpportunitySale } from '../../domain/crm-opportunities'
import { crmFollowUpCustomer } from '../crm-follow-ups'

export async function canReadOpportunityCommerce(actor: AuthedUser, reader: Prisma.TransactionClient) {
  return currentAdminHasPermission(actor, 'orders.manage') && await isModuleEnabled('store', reader)
}

export function awaitingQuotationWhere(now: Date): Prisma.CrmOpportunityWhereInput {
  return {
    stage: { in: OPEN_OPPORTUNITY_STAGES },
    quotations: { some: {
      sharedAt: { not: null, lte: now },
      quotation: { status: 'OPEN', orderId: null, expiresAt: { gt: now }, customer: crmFollowUpCustomer },
    } },
  }
}

const settledOpportunityOrder = { status: 'PAID', invoice: { is: { status: 'PAID', paidAt: { not: null } } } } satisfies Prisma.OrderWhereInput

export function paidDecisionWhere(): Prisma.CrmOpportunityWhereInput {
  return { stage: { in: OPEN_OPPORTUNITY_STAGES }, quotations: { some: { quotation: { order: settledOpportunityOrder } } } }
}

/** Use the linked Store records. Match the customer before exposing a result or order ID. */
export async function opportunitySales(rows: { id: number; userId: number; stage: string }[], now: Date, reader: Prisma.TransactionClient = db) {
  const sales = new Map<number, OpportunitySale>()
  if (!rows.length) return sales
  const links = await reader.crmOpportunityQuotation.findMany({
    where: { opportunityId: { in: rows.map(row => row.id) } }, orderBy: { quotationId: 'desc' },
    select: { opportunityId: true, sharedAt: true, quotation: { select: { userId: true, status: true, updatedAt: true, expiresAt: true,
      order: { select: { id: true, userId: true, status: true, updatedAt: true, invoice: { select: { status: true, updatedAt: true, paidAt: true } } } },
    } } },
  })
  for (const row of rows) {
    const related = links.filter(link => link.opportunityId === row.id && link.quotation.userId === row.userId)
    const ordered = related.filter(link => link.quotation.order)
    const link = ordered[0] ?? related[0]
    if (!link) continue
    const { quotation, sharedAt } = link
    const order = quotation.order
    let state: OpportunitySale['state']
    let orderId: number | null = null
    let recordedAt = sharedAt && sharedAt > quotation.updatedAt ? sharedAt : quotation.updatedAt
    if (ordered.length > 1 || (order && order.userId !== row.userId) || (!order && quotation.status === 'CONVERTED')) state = 'REVIEW'
    else if (order) {
      orderId = order.id
      recordedAt = order.invoice && order.invoice.updatedAt > order.updatedAt ? order.invoice.updatedAt : order.updatedAt
      const invoiceStatus = order.invoice?.status
      state = order.status === 'REFUNDED' || invoiceStatus === 'REFUNDED' ? 'REFUNDED'
        : order.status === 'PAID' && invoiceStatus === 'PAID' && order.invoice?.paidAt ? 'PAID'
        : order.status === 'PAID' || invoiceStatus === 'PAID' || !invoiceStatus ? 'REVIEW'
        : order.status === 'CANCELLED' || invoiceStatus === 'VOID' ? 'CANCELLED' : 'PENDING'
    } else state = quotation.status === 'CANCELLED' ? 'CANCELLED' : quotation.expiresAt <= now ? 'EXPIRED' : sharedAt ? 'SHARED' : 'DRAFT'
    sales.set(row.id, { state, orderId, recordedAt: recordedAt.toISOString(), needsDecision: state === 'PAID' && !isClosedOpportunity(row.stage) })
  }
  return sales
}

export async function opportunityCommerceReport(where: Prisma.CrmOpportunityWhereInput) {
  const paid: Prisma.CrmOpportunityWhereInput = {
    AND: [where, { quotations: { some: { quotation: { order: { status: 'PAID' } } } } }],
  }
  const [opportunities, paidOpportunities, estimates, actual] = await db.$transaction([
    db.crmOpportunity.count({ where }),
    db.crmOpportunity.count({ where: paid }),
    db.crmOpportunity.groupBy({ where: paid, by: ['currency'], _sum: { amountMinor: true }, orderBy: { currency: 'asc' } }),
    db.order.groupBy({
      where: { status: 'PAID', quotation: { crmLink: { opportunity: where } } },
      by: ['currency'], _sum: { totalMinor: true }, orderBy: { currency: 'asc' },
    }),
  ], process.env.DATABASE_URL?.startsWith('file:') ? undefined : { isolationLevel: 'RepeatableRead' })
  const estimated = new Map(estimates.map(row => [row.currency, row._sum?.amountMinor ?? 0n]))
  const captured = new Map(actual.map(row => [row.currency, row._sum?.totalMinor ?? 0n]))
  const currencies = Array.from(new Set([...estimated.keys(), ...captured.keys()])).sort()
  return {
    opportunities, paidOpportunities,
    conversionRate: opportunities ? Math.round(paidOpportunities * 1000 / opportunities) / 10 : 0,
    totals: currencies.map(currency => ({
      currency, estimatedMinor: String(estimated.get(currency) ?? 0n), paidMinor: String(captured.get(currency) ?? 0n),
    })),
  }
}
