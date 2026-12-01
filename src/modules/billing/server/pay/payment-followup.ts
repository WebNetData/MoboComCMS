import type { Prisma } from '@prisma/client'
import { PayError, type AdminPayFollowup } from '@/modules/billing/domain/pay'
import { paymentTimeline, timelinePaymentFields } from './payment-followup/timeline'

const noticeFields = { id: true, sourceType: true, status: true, code: true, amountMinor: true, transferReference: true, receivedAt: true } as const
const bankFields = { id: true, status: true, amountMinor: true, transferReference: true, createdAt: true } as const
const decisionActions = [
  'payment.create', 'payment.verified', 'payment.cancel', 'payment.replace', 'payment.ticket.linked',
  'refund.request', 'refund.review', 'refund.ready', 'refund.decline', 'refund.fund', 'refund.complete', 'refund.release',
  'receipt.submit', 'receipt.approve', 'receipt.reject',
  'bale.quote', 'bale.accept', 'transfer.review', 'transfer.paid', 'transfer.receipt', 'transfer.receipt-review',
  'transfer-review.assign', 'transfer-review.dismiss', 'transfer-review.confirm', 'transfer-review.reject', 'transfer-review.defer', 'transfer-review.release', 'transfer-review.resolve',
].map(action => 'mobocom-pay.' + action)

export async function paymentFollowup(tx: Prisma.TransactionClient, id: string): Promise<AdminPayFollowup> {
  const row = await tx.payPayment.findUnique({
    where: { id },
    select: {
      id: true, externalId: true, status: true, expiresAt: true, payerVerifiedAt: true,
      gatewayAttemptProvider: true, gatewayAttemptStatus: true,
      merchant: { select: { name: true, status: true, userId: true } }, terminal: { select: { name: true, active: true } },
      ...timelinePaymentFields,
      bankEvent: { select: bankFields },
      bankAttestations: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 20, select: bankFields },
      invoice: { select: { status: true, number: true, issuedAt: true, _count: { select: { receipts: { where: { status: 'PENDING' } } } }, gateway: { select: { provider: true, active: true } },
        receipts: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 20,
          select: { id: true, status: true, trackingCode: true, adminNote: true, amountMinor: true, createdAt: true, reviewedAt: true, image: true } },
        baleCollections: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 20,
          select: { id: true, status: true, expiresAt: true, activeInvoiceId: true, reviewReason: true, sourceBindings: true,
            settlementMethod: true, receiptId: true, receiptAmountRial: true,
            notice: { select: noticeFields },
            transferReviews: { orderBy: { reviewedAt: 'desc' }, take: 20, select: { notice: { select: noticeFields } } },
          } },
      } },
    },
  })
  if (!row) throw new PayError('پرداخت پیدا نشد', 404)

  const collections = row.invoice?.baleCollections ?? []
  const evidence = new Map<string, AdminPayFollowup['evidence'][number]>()
  const targets = new Set([id, ...collections.map(collection => collection.id)])
  for (const collection of collections) {
    for (const { notice } of collection.transferReviews) {
      targets.add('transfer-review:' + notice.id)
      evidence.set(notice.id, noticeEvidence(notice, 'REVIEW'))
    }
  }
  for (const collection of collections) {
    if (collection.notice) {
      targets.add('transfer-review:' + collection.notice.id)
      const confirmed = collection.status === 'PAID' && ['AUTO', 'REVIEWED_NOTICE'].includes(collection.settlementMethod)
      evidence.set(collection.notice.id, noticeEvidence(collection.notice, confirmed ? 'MATCHED' : 'REVIEW'))
    }
  }
  const bankItems = [...row.bankAttestations, ...(row.bankEvent ? [row.bankEvent] : [])]
  for (const item of bankItems) {
    evidence.set(item.id, { id: item.id, source: 'BANK', status: item.status, code: '',
      relationship: item.id === row.bankEvent?.id ? 'MATCHED' : 'ATTESTED',
      amountRial: item.amountMinor.toString(), reference: item.transferReference, receivedAt: item.createdAt.toISOString() })
  }
  const history = await tx.auditLog.findMany({
    where: { targetType: 'mobocom-pay', targetId: { in: [...targets] }, action: { in: decisionActions } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 40,
    select: { id: true, action: true, metadata: true, createdAt: true },
  })
  const reportedAmounts = new Map(collections.flatMap(collection => collection.receiptId && collection.receiptAmountRial !== null
    ? [[collection.receiptId, collection.receiptAmountRial] as const] : []))
  const receipts = (row.invoice?.receipts ?? []).map(receipt => ({
    id: receipt.id, status: receipt.status, reference: receipt.trackingCode, hasImage: Boolean(receipt.image),
    note: receipt.adminNote, amountRial: (reportedAmounts.get(receipt.id) ?? receipt.amountMinor).toString(),
    submittedAt: receipt.createdAt.toISOString(), reviewedAt: receipt.reviewedAt?.toISOString() ?? null,
  }))
  const current = collections.find(collection => collection.activeInvoiceId !== null) ?? collections[0]
  const hasPendingReceipt = (row.invoice?._count.receipts ?? 0) > 0
  let wait: AdminPayFollowup['wait'] = null
  const now = new Date()
  let reason = current?.reviewReason || null
  if (row.status === 'CANCELLED') {
    wait = null
  } else if (row.status === 'PAID') {
    if (hasPendingReceipt) { wait = 'REVIEW'; reason = 'RECEIPT_PENDING_AFTER_PAID' }
    else if (row.botDelivery && ['UNKNOWN', 'BLOCKED'].includes(row.botDelivery.status)) { wait = 'DELIVERY'; reason = row.botDelivery.status }
  } else if (!row.terminal.active || row.merchant.status !== 'ACTIVE') {
    wait = 'GATEWAY'; reason = row.terminal.active ? 'MERCHANT_INACTIVE' : 'TERMINAL_INACTIVE'
  } else if (row.invoice?.gateway?.active === false || row.gatewayAttemptStatus === 'FAILED') {
    wait = 'GATEWAY'; reason = row.invoice?.gateway?.active === false ? 'GATEWAY_INACTIVE' : 'GATEWAY_FAILED'
  } else if (current?.status === 'REVIEW') wait = 'REVIEW'
  else if (hasPendingReceipt || row.status === 'UNDER_REVIEW' || current?.status === 'UNDER_REVIEW') {
    wait = current?.status === 'UNDER_REVIEW' && !current.notice && current.expiresAt > now && hasSmsBinding(current.sourceBindings) ? 'BANK_SMS' : 'REVIEW'
  } else if (row.status === 'EXPIRED' || (current?.expiresAt ?? row.expiresAt) <= now) wait = 'EXPIRED'
  else if (!row.payerVerifiedAt) wait = 'PHONE'
  else if (!row.invoice) wait = 'GATEWAY'
  else if (current || ['CARD_TRANSFER', 'MANUAL'].includes(row.invoice.gateway?.provider ?? '')) wait = 'RECEIPT'
  else wait = 'GATEWAY'

  if (!wait) reason = null
  const evidenceItems = [...evidence.values()].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt) || a.id.localeCompare(b.id))
  const decisions = history.map(event => {
    let note: string | null = null, decision: string | null = null
    try {
      const stored = JSON.parse(event.metadata)
      if (typeof stored.note === 'string') note = stored.note.slice(0, 400)
      if (['approve', 'reject', 'already-paid', 'MANUAL', 'AUTO', 'REVIEWED_NOTICE'].includes(stored.action ?? stored.method)) decision = stored.action ?? stored.method
    } catch { /* Historical metadata may predate this projection. */ }
    return { id: event.id, action: event.action, note, decision, at: event.createdAt.toISOString() }
  })
  return {
    orderReference: row.externalId, merchantName: row.merchant.name, terminalName: row.terminal.name,
    paymentStatus: row.status, invoiceStatus: row.invoice?.status ?? null,
    gateway: row.invoice?.gateway?.provider || row.gatewayAttemptProvider || null,
    wait, reason, receipts,
    evidence: evidenceItems.slice(0, 25), decisions,
    ...await paymentTimeline(tx, row, { receipts, evidence: evidenceItems, decisions }),
  }
}

function hasSmsBinding(serialized: string) {
  try {
    const binding = JSON.parse(serialized)
    return Array.isArray(binding?.sms) && binding.sms.length > 0
  } catch { return false }
}

function noticeEvidence(notice: Prisma.PayBaleNoticeGetPayload<{ select: typeof noticeFields }>, relationship: 'MATCHED' | 'REVIEW'): AdminPayFollowup['evidence'][number] {
  return { id: notice.id, source: notice.sourceType, status: notice.status, code: notice.code, relationship,
    amountRial: notice.amountMinor?.toString() ?? null, reference: notice.transferReference, receivedAt: notice.receivedAt.toISOString() }
}
