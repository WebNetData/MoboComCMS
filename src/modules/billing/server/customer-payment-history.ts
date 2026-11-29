import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { currentAdminHasPermission, type AuthedUser } from '@/modules/identity/server/access'
import { minorToDecimal, normalizeCurrency } from '@/shared/money'

export async function customerPaymentHistory(userId: number, actor: AuthedUser | undefined, id?: number, reader: Pick<Prisma.TransactionClient, 'payment'> = db) {
  if (!actor || !currentAdminHasPermission(actor, 'invoices.manage')) return { status: 'restricted' as const, rows: [], hasMore: false }
  const mayOpenLedger = currentAdminHasPermission(actor, 'finance.manage')
  const rows = await reader.payment.findMany({
    where: {
      id,
      provider: { not: 'MOBOCOM_PAY_ADJUSTMENT' },
      AND: [
        { OR: [{ userId }, { invoice: { userId } }, { order: { userId } }] },
        { OR: [{ userId }, { userId: null }] },
        { OR: [{ invoice: { userId } }, { invoice: { userId: null } }, { invoiceId: null }] },
        { OR: [{ order: { userId } }, { orderId: null }] },
      ],
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 31,
    select: { id: true, amountMinor: true, currency: true, status: true, createdAt: true, confirmedAt: true,
      invoice: { select: { id: true, number: true, currency: true } }, orderId: true },
  })
  return {
    status: 'available' as const, hasMore: rows.length > 30,
    rows: rows.slice(0, 30).map(row => ({
      id: row.id, amount: minorToDecimal(row.amountMinor, normalizeCurrency(row.currency)), currency: row.currency,
      state: row.status, at: (row.confirmedAt ?? row.createdAt).toISOString(),
      invoice: row.invoice?.number ?? null,
      href: mayOpenLedger ? '/admin/payments?paymentId=' + row.id : row.invoice ? '/admin/invoices?' + new URLSearchParams({ focus: String(row.invoice.id), currency: row.invoice.currency }) : '',
    })),
  }
}
