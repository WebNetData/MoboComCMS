import { Prisma } from '@prisma/client'
import { PayError } from '@/modules/billing/domain/pay'
import { auditSystemStrict } from '@/platform/audit/server'
import { payTransaction } from '../context'
import { settleTransferCollection } from './collection-settle'
import { collectionSourceActor } from './collection-proof'

/** Only immutable, authenticated source facts and the globally reserved amount select a quote. */
export async function matchBaleNotice(id: string) {
  return payTransaction(async tx => {
    const notice = await tx.payBaleNotice.findUniqueOrThrow({ where: { id } })
    if (notice.sourceType !== 'SMS') return { financialApproval: false }
    if (notice.status !== 'ORIGINAL_TRANSFER' || notice.direction !== 'CREDIT' || !notice.amountMinor) return { financialApproval: false, code: notice.code }
    const initial = await tx.payBaleCollection.findUnique({ where: { collectedRial: notice.amountMinor } })
    if (!initial || initial.bankAccountId !== notice.bankAccountId) return { financialApproval: false, code: 'NO_EXACT_QUOTE' }
    await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id" = ${initial.invoiceId} FOR UPDATE`)
    const row = await tx.payBaleCollection.findUniqueOrThrow({ where: { id: initial.id } })
    if (row.status === 'PAID') return { financialApproval: true, alreadyPaid: true, collectionId: row.id, collectionStatus: row.status }
    if (row.status === 'REVIEW') return { financialApproval: false, reviewRequired: true, code: row.reviewReason || 'REVIEW_REQUIRED', collectionId: row.id, collectionStatus: row.status }
    if (row.receiptAmountRial !== null && row.receiptAmountRial !== row.collectedRial && row.receiptId &&
      await tx.paymentReceipt.count({ where: { id: row.receiptId, reportedAmountMinor: { not: null } } }))
      return { financialApproval: false, reviewRequired: true, code: 'REPORTED_AMOUNT_REVIEW', collectionId: row.id, collectionStatus: row.status }
    const { actor, invoice } = await collectionSourceActor(tx, row, notice)
    const review = async (reason: string) => {
      const claim = await tx.payBaleCollection.updateMany({ where: { id: row.id, status: row.status, principalPaymentId: null }, data: { status: 'REVIEW', activeInvoiceId: null, noticeId: notice.id, reviewReason: reason } })
      if (claim.count !== 1) throw new PayError('درخواست هم‌زمان تغییر کرد', 409)
      await auditSystemStrict({ actor: actor!, action: 'mobocom-pay.transfer.review', targetType: 'mobocom-pay', targetId: row.id, metadata: { reason, noticeId: notice.id } }, tx)
      return { financialApproval: false, reviewRequired: true, code: reason, collectionId: row.id, collectionStatus: 'REVIEW' }
    }
    if (invoice.status !== 'UNPAID') return review('INVOICE_ALREADY_SETTLED')
    // Text bank dates/account numbers never determine eligibility. Protocol/device receipt metadata does.
    if (!row.acceptedAt || notice.receivedAt < row.createdAt || notice.receivedAt < row.acceptedAt || notice.receivedAt < row.validFrom ||
      notice.sourceSentAt < row.acceptedAt || notice.sourceSentAt < row.validFrom)
      return { financialApproval: false, code: 'NOTICE_BEFORE_PAYMENT_WINDOW', collectionId: row.id, collectionStatus: row.status }
    if (row.status === 'EXPIRED' || notice.receivedAt >= row.expiresAt || notice.sourceSentAt >= row.expiresAt) {
      // Keep an existing receipt, or the late receipt option for an accepted Rial quote, actionable.
      if (row.status === 'UNDER_REVIEW' || (row.status === 'PENDING' && invoice.payCollection?.creditCurrency === 'IRR')) {
        return { financialApproval: false, reviewRequired: true, code: 'LATE_TRANSFER', collectionId: row.id, collectionStatus: row.status }
      }
      return review('LATE_TRANSFER')
    }
    return settleTransferCollection(tx, row, { method: 'AUTO', noticeId: notice.id, actor })
  })
}
