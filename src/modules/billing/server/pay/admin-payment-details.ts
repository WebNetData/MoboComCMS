import { PayError, type AdminPayPaymentDetails } from '@/modules/billing/domain/pay'
import { requirePerm } from '@/modules/identity/server/access'
import { actorHasFullAccess } from '@/modules/identity/server/staff-guard'
import { decryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { normalizeMobile } from '@/modules/sms/domain/sms'
import { paymentFollowup } from './payment-followup'
import { payAudit, payContext, payTransaction, type PayActor } from './context'
import { storedPayOrder } from '@/modules/billing/domain/pay-order'
import { allowedDepartmentSlugs } from '@/modules/support/server/department-access'

const receiptFields = { id: true, invoiceId: true, imageDigest: true, bankAccountId: true, trackingCode: true, paidAt: true, createdAt: true, reviewedAt: true } as const
const iso = (date: Date | null | undefined) => date?.toISOString() ?? null

export function adminPayPaymentDetails(actor: PayActor, id: string, purpose: 'view' | 'export' = 'view'): Promise<AdminPayPaymentDetails> {
  return payTransaction(async tx => {
    await payContext(actor, tx, 'mobocom-pay.manage')
    const admin = await requirePerm(actor.req, 'mobocom-pay.manage', tx)
    if (!admin || admin.id !== actor.id || actor.machine) throw new PayError('دسترسی این پرداخت مجاز نیست', 403)
    const canReadPhone = purpose === 'view' && actorHasFullAccess(admin)
    const row = await tx.payPayment.findUnique({
      where: { id },
      select: {
        createdAt: true, expiresAt: true, paidAt: true, transferReference: true, payerPhoneLast4: true, payerVerifiedAt: true, orderDetails: true, payerAccountId: true,
        ...(canReadPhone && { payerPhoneCiphertext: true }),
        ...(canReadPhone && { payerAccount: { select: { name: true, telegramId: true, telegramUsername: true } } }),
        ...(canReadPhone && { botDelivery: { select: { customerContactCiphertext: true } } }),
        bankEvent: { select: { transferReference: true, occurredAt: true } },
        invoice: { select: {
          number: true, issuedAt: true, paidAt: true,
          payments: { where: { status: 'CONFIRMED', provider: { not: 'MOBOCOM_PAY_ADJUSTMENT' } }, orderBy: { id: 'desc' }, take: 1, select: { id: true } },
          receipts: { where: { status: { in: ['APPROVED', 'PENDING'] } }, orderBy: { id: 'desc' }, take: 1, select: receiptFields },
          baleCollections: { where: { OR: [{ status: 'PAID' }, { activeInvoiceId: { not: null } }] }, orderBy: { createdAt: 'desc' }, take: 1, select: {
            principalPaymentId: true, expiresAt: true, receipt: { select: receiptFields },
            notice: { select: { transferReference: true, occurredFrom: true, occurredBefore: true } },
          } },
        } },
      },
    })
    if (!row) throw new PayError('پرداخت پیدا نشد', 404)
    let phone = ''
    if (row.payerVerifiedAt && row.payerPhoneCiphertext) {
      try { phone = normalizeMobile(decryptPanelCredential(row.payerPhoneCiphertext)) } catch { /* Old credentials may no longer decrypt. */ }
    }
    if (phone) await payAudit(tx, actor, 'payment.payer-phone.read', id)
    const payerAccount = row.payerAccount ?? null
    if (payerAccount) await payAudit(tx, actor, 'payment.payer-account.read', id)
    let botCustomer: AdminPayPaymentDetails['botCustomer'] = null
    if (row.botDelivery?.customerContactCiphertext) {
      try {
        botCustomer = JSON.parse(decryptPanelCredential(row.botDelivery.customerContactCiphertext))
      } catch { /* A retired encryption key may make an old snapshot unavailable. */ }
    }
    if (botCustomer) await payAudit(tx, actor, 'payment.bot-customer.read', id)
    const invoice = row.invoice
    const collection = invoice?.baleCollections[0]
    const receipt = collection?.receipt ?? invoice?.receipts[0]
    const notice = collection?.notice
    const [imageRepeat, referenceRepeat] = receipt ? await Promise.all([
      receipt.imageDigest ? tx.paymentReceipt.findFirst({
        where: { invoiceId: { not: receipt.invoiceId }, imageDigest: receipt.imageDigest }, select: { id: true },
      }) : null,
      receipt.trackingCode && receipt.bankAccountId ? tx.paymentReceipt.findFirst({
        where: { invoiceId: { not: receipt.invoiceId }, bankAccountId: receipt.bankAccountId,
          trackingCode: { equals: receipt.trackingCode, mode: 'insensitive' } }, select: { id: true },
      }) : null,
    ]) : [null, null]
    if (purpose === 'export') await payAudit(tx, actor, 'payment.dossier.export', id)
    const support = purpose === 'view' ? await requirePerm(actor.req, 'tickets.handle', tx) : null
    const departments = support ? await allowedDepartmentSlugs(support, tx) : []
    const supportTickets = support && row.payerAccountId ? await tx.ticket.findMany({
      where: { payPaymentId: id, userId: row.payerAccountId, ...(departments && { department: { in: departments } }) },
      select: { id: true, status: true, appealedPayReceiptId: true }, orderBy: { id: 'desc' }, take: 20,
    }) : []
    return {
      supportTickets,
      canLinkSupportTicket: Boolean(support && row.payerAccountId),
      order: storedPayOrder(row.orderDetails),
      receiptAlerts: receipt && (imageRepeat || referenceRepeat)
        ? [{ receiptId: receipt.id, repeatedImage: Boolean(imageRepeat), repeatedReference: Boolean(referenceRepeat) }] : [],
      canReadCustomerHistory: Boolean(canReadPhone && (phone || botCustomer)),
      followup: await paymentFollowup(tx, id),
      invoiceNumber: invoice?.number ?? null,
      transactionNumber: collection?.principalPaymentId ?? invoice?.payments[0]?.id ?? null,
      bankReference: row.bankEvent?.transferReference || notice?.transferReference || null,
      receiptReference: receipt?.trackingCode || null,
      reportedReference: row.transferReference || null,
      payerPhone: phone || null,
      payerAccount,
      payerPhoneLast4: purpose === 'view' && row.payerVerifiedAt && /^\d{4}$/.test(row.payerPhoneLast4) ? row.payerPhoneLast4 : null,
      payerVerifiedAt: purpose === 'view' ? iso(row.payerVerifiedAt) : null,
      botCustomer,
      createdAt: row.createdAt.toISOString(), expiresAt: (collection?.expiresAt ?? row.expiresAt).toISOString(),
      invoiceIssuedAt: iso(invoice?.issuedAt),
      confirmedAt: iso(row.paidAt ?? invoice?.paidAt),
      bankOccurredAt: iso(row.bankEvent?.occurredAt),
      bankOccurredFrom: iso(notice?.occurredFrom), bankOccurredBefore: iso(notice?.occurredBefore),
      receiptPaidAt: iso(receipt?.paidAt), receiptSubmittedAt: iso(receipt?.createdAt),
      receiptReviewedAt: iso(receipt?.reviewedAt),
    }
  })
}
