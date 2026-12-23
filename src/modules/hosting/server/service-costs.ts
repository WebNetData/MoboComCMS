import type { Prisma } from '@prisma/client'
import { cloudOrderMeta } from '@/modules/checkout/domain/surface'
import type { ServiceCostCategory, ServiceCostInvoice, ServiceCostPeriod, ServiceCostReport } from '@/modules/hosting/domain/service-costs'
import { walletAmount, walletAmountIn, walletCurrency } from '@/modules/wallet/domain/units'
import { db } from '@/platform/database/prisma'
import { normalizeCurrency } from '@/shared/money'

const pageSize = 12
const batchSize = 100
const dayMs = 24 * 60 * 60_000
const invoiceSelect = {
  id: true, number: true, issuedAt: true, expiresAt: true, status: true,
  totalMinor: true, walletAppliedMinor: true, currency: true,
  order: { select: { id: true, meta: true } },
} satisfies Prisma.InvoiceSelect

type InvoiceRow = Prisma.InvoiceGetPayload<{ select: typeof invoiceSelect }>
type Totals = { paid: bigint; usage: bigint; returned: bigint; due: bigint; billedHours: number }
const renewalRefundKey = (orderId: number) => `hosting-renew-refund:${orderId}`

function classify(order: NonNullable<InvoiceRow['order']>, serviceId: number, purchaseId: number | null): ServiceCostCategory | null {
  const meta = cloudOrderMeta(order.meta)
  if (order.id === purchaseId && meta?.kind === 'hosting') return 'PURCHASE'
  if (meta?.serviceId !== serviceId) return null
  if (meta.kind === 'hosting-renewal') return 'RENEWAL'
  if (meta.kind !== 'hosting-addon') return null
  if (meta.addon === 'TRAFFIC') return 'TRAFFIC'
  if (meta.addon === 'UPGRADE') return 'UPGRADE'
  return 'ADD_ON'
}

function invoiceWhere(userId: number, serviceId: number, purchaseId: number | null, issuedAt: Prisma.DateTimeFilter): Prisma.InvoiceWhereInput {
  const related = {
    AND: [
      { OR: [{ meta: { contains: '"hosting-renewal"' } }, { meta: { contains: '"hosting-addon"' } }] },
      { meta: { contains: String(serviceId) } },
    ],
  }
  return {
    userId, kind: 'BILLING', issuedAt,
    order: { is: { userId, OR: purchaseId === null ? [related] : [{ id: purchaseId }, related] } },
  }
}

function cap(value: bigint, maximum: bigint) {
  return value > maximum ? maximum : value < 0n ? 0n : value
}

function creditInInvoiceCurrency(amount: bigint, storedCurrency: string, invoiceCurrency: string) {
  const stored = normalizeCurrency(storedCurrency)
  if (walletCurrency(stored) !== walletCurrency(invoiceCurrency)) return 0n
  return walletAmountIn(walletAmount(amount, stored), invoiceCurrency)
}

async function invoiceReport(
  tx: Prisma.TransactionClient, userId: number, serviceId: number, purchaseId: number | null,
  dates: Prisma.DateTimeFilter, page: number, now: Date, totalsFor: (currency: string) => Totals,
) {
  const where = invoiceWhere(userId, serviceId, purchaseId, dates)
  let cursor: number | undefined
  let invoiceCount = 0
  const invoices: ServiceCostInvoice[] = []
  let tail: ServiceCostInvoice[] = []
  const skip = (page - 1) * pageSize

  for (;;) {
    const rows: InvoiceRow[] = await tx.invoice.findMany({
      where, select: invoiceSelect, orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }], take: batchSize,
      ...(cursor === undefined ? {} : { cursor: { id: cursor }, skip: 1 }),
    })
    const matched = rows.flatMap(invoice => {
      if (!invoice.order) return []
      const category = classify(invoice.order, serviceId, purchaseId)
      return category ? [{ invoice, category, orderId: invoice.order.id }] : []
    })
    const renewalKeys = matched.flatMap(row => row.category === 'RENEWAL' && row.invoice.status === 'PAID' ? [renewalRefundKey(row.orderId)] : [])
    const credits = renewalKeys.length ? await tx.walletTx.findMany({
      where: { userId, type: 'REFUND', status: 'DONE', idempotencyKey: { in: renewalKeys }, reversedBy: { isNot: { status: 'DONE' } } },
      select: { orderId: true, invoiceId: true, amountMinor: true, currency: true, idempotencyKey: true },
    }) : []
    const byCreditKey = new Map(credits.map(credit => [credit.idempotencyKey, credit]))
    for (const { invoice, category, orderId } of matched) {
      const { totalMinor } = invoice
      const currency = normalizeCurrency(invoice.currency)
      const credit = category === 'RENEWAL' ? byCreditKey.get(renewalRefundKey(orderId)) : undefined
      const walletReturn = credit && credit.orderId === orderId && (credit.invoiceId === null || credit.invoiceId === invoice.id)
        ? cap(creditInInvoiceCurrency(credit.amountMinor, credit.currency, currency), totalMinor) : 0n
      const status = invoice.status === 'UNPAID' && invoice.expiresAt && invoice.expiresAt <= now ? 'EXPIRED' : invoice.status
      const refunded = status === 'REFUNDED' ? totalMinor : walletReturn
      const due = status === 'UNPAID' ? totalMinor - cap(invoice.walletAppliedMinor, totalMinor) : 0n
      const totals = totalsFor(currency)
      totals.paid += status === 'PAID' ? totalMinor - walletReturn : 0n
      totals.returned += refunded
      totals.due += due
      const item: ServiceCostInvoice = {
        number: invoice.number, category, issuedAt: invoice.issuedAt.toISOString(), status, currency,
        billedMinor: totalMinor.toString(), returnedMinor: refunded.toString(), dueMinor: due.toString(),
      }
      if (invoiceCount >= skip && invoices.length < pageSize) invoices.push(item)
      if (invoiceCount % pageSize === 0) tail = []
      tail.push(item)
      invoiceCount++
    }
    if (rows.length < batchSize) break
    cursor = rows.at(-1)?.id
  }
  const pages = Math.max(1, Math.ceil(invoiceCount / pageSize))
  return { page: Math.min(page, pages), pages, invoiceCount, invoices: page > pages ? tail : invoices }
}

export async function hostingServiceCostReport(
  userId: number, serviceId: number, period: ServiceCostPeriod, page: number, now = new Date(),
): Promise<ServiceCostReport | null> {
  const from = period === 'all' ? null : new Date(+now - Number(period) * dayMs)
  const dates = { ...(from ? { gte: from } : {}), lte: now }
  return db.$transaction(async tx => {
    const service = await tx.hostingService.findFirst({ where: { id: serviceId, userId }, select: { orderId: true } })
    if (!service) return null
    const values = new Map<string, Totals>()
    const totalFor = (currency: string) => {
      const existing = values.get(currency)
      if (existing) return existing
      const totals = { paid: 0n, usage: 0n, returned: 0n, due: 0n, billedHours: 0 }
      values.set(currency, totals)
      return totals
    }
    const hourGroups = await tx.hostingUsageCharge.groupBy({
      by: ['currency'], where: { serviceId, userId, hourStart: dates }, _sum: { amountMinor: true }, _count: true,
    })
    for (const group of hourGroups) {
      const total = totalFor(normalizeCurrency(group.currency))
      total.usage += group._sum.amountMinor ?? 0n
      total.billedHours += group._count
    }
    const history = await invoiceReport(tx, userId, serviceId, service.orderId, dates, page, now, totalFor)
    return {
      period, from: from?.toISOString() ?? null, checkedAt: now.toISOString(), ...history,
      totals: [...values].sort(([a], [b]) => a.localeCompare(b)).map(([currency, total]) => ({
        currency, billedHours: total.billedHours, paidInvoiceMinor: total.paid.toString(), usageMinor: total.usage.toString(),
        costMinor: (total.paid + total.usage).toString(), refundedMinor: total.returned.toString(), dueMinor: total.due.toString(),
      })),
    }
  }, {
    isolationLevel: /^postgres(?:ql)?:/i.test(process.env.DATABASE_URL ?? '') ? 'RepeatableRead' : 'Serializable',
  })
}
