import type { PayBaleNotice, Prisma } from '@prisma/client'
import type { TransferSuggestion } from '@/modules/billing/domain/pay-transfer-operations'

/** Review hints only. The approval command independently verifies the complete proof. */
export async function transferSuggestions(tx: Prisma.TransactionClient, notice: PayBaleNotice, invoiceScope: Prisma.InvoiceWhereInput): Promise<TransferSuggestion[]> {
  if (notice.sourceType !== 'SMS' || notice.amountMinor === null) return []
  const amount = notice.amountMinor
  const near = 5000n
  const span = 2 * 60 * 60_000
  const where = { bankAccountId: notice.bankAccountId, invoice: invoiceScope }
  const select = { id: true, collectedRial: true, acceptedAt: true, settlementMethod: true, status: true,
    receipt: { select: { status: true } }, invoice: { select: { number: true, status: true } } } as const
  const [exact, nearby] = await Promise.all([
    tx.payBaleCollection.findFirst({ where: { ...where, collectedRial: amount }, select }),
    tx.payBaleCollection.findMany({
      where: { ...where, collectedRial: { gte: amount - near, lte: amount + near, not: amount },
        receiptId: { not: null }, status: { in: ['UNDER_REVIEW', 'EXPIRED', 'REVIEW'] },
        invoice: { ...invoiceScope, status: 'UNPAID' },
        acceptedAt: { lte: notice.sourceSentAt }, expiresAt: { gte: new Date(+notice.sourceSentAt - span) },
      },
      select, orderBy: [{ acceptedAt: 'desc' }, { id: 'desc' }], take: 8,
    }),
  ])
  return (exact ? [exact, ...nearby] : nearby).map(row => ({
    id: row.id, invoiceNumber: row.invoice.number, amountRial: row.collectedRial.toString(),
    deltaRial: (amount - row.collectedRial).toString(), acceptedAt: row.acceptedAt?.toISOString() ?? null,
    receiptStatus: row.receipt?.status ?? null, paid: row.status === 'PAID' || row.invoice.status === 'PAID',
    settlementMethod: row.settlementMethod,
  }))
}
