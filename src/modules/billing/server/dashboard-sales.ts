import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import type { DashboardSales } from '@/modules/billing/domain/dashboard-finance'
import { normalizeCurrency, toMinor } from '@/shared/money'
import { tehranDay } from '@/shared/time/day'

export async function dashboardSales(memberId: number, now = new Date()): Promise<DashboardSales> {
  const where: Prisma.InvoiceWhereInput = {
    kind: 'BILLING', status: 'PAID', paidAt: { gte: new Date(`${tehranDay(now)}T00:00:00+03:30`), lte: now },
  }
  const [exact, legacy] = await db.$transaction(tx => Promise.all([
    tx.invoice.groupBy({ by: ['currency'], where: { ...where, totalMinor: { not: 0n } }, _sum: { totalMinor: true }, _count: { _all: true } }),
    tx.invoice.groupBy({ by: ['currency', 'total'], where: { ...where, totalMinor: 0n }, _count: { _all: true } }),
  ]), { isolationLevel: 'Serializable' })

  const totals = new Map<string, { count: number; amount: bigint }>()
  function add(currency: string, count: number, amount: bigint) {
    const total = totals.get(currency) ?? { count: 0, amount: 0n }
    totals.set(currency, { count: total.count + count, amount: total.amount + amount })
  }
  for (const row of exact) add(normalizeCurrency(row.currency), row._count._all, row._sum.totalMinor ?? 0n)
  for (const row of legacy) {
    const currency = normalizeCurrency(row.currency)
    add(currency, row._count._all, toMinor(row.total, currency) * BigInt(row._count._all))
  }
  const currencies = Array.from(totals, ([currency, total]) => ({ currency, count: total.count, totalMinor: total.amount.toString() }))
    .sort((a, b) => a.currency.localeCompare(b.currency, 'en'))
  return { memberId, asOf: now.toISOString(), currencies }
}
