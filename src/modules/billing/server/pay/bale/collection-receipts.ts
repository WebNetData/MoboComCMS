import { createHash, randomUUID } from 'node:crypto'
import { notifyPayReceiptRejection } from '../invoice-messages'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Prisma } from '@prisma/client'
import type { NextRequest } from 'next/server'
import { assertOwnPayReceiptReview } from '../receipt-review-access'
import { requirePerm } from '@/modules/identity/server/access'
import { sniffImage } from '@/shared/files/image-type'
import { latinDigits, normalizeReceipt } from '@/modules/billing/domain/card-transfer'
import { reportedReceiptAmount } from '@/modules/billing/domain/pay-receipt-amount'
import { readReceiptMultipart, receiptDirectory } from '@/modules/billing/server/card-transfer'
import { PayError } from '@/modules/billing/domain/pay'
import { auditSystemStrict } from '@/platform/audit/server'
import { payContext, payTransaction } from '../context'
import { collectionFor, baleCheckout, collectionReceiptAvailability } from './collection-view'
import { settleTransferCollection } from './collection-settle'
import { collectionConfirmation, receiptReviewResult } from '../confirmation'
import { approvalReference } from '../receipt-reference'
import { queueTransferMatch, recoverTransferMatch } from './match-job'

export async function submitCollectionReceipt(req: NextRequest, id: string) {
  if (await payTransaction(async tx => Boolean((await collectionFor(tx, id, req)).receiptId))) return baleCheckout(id, req)
  const form = await readReceiptMultipart(req)
  const fields = Object.fromEntries([...form.entries()].filter(([, value]) => typeof value === 'string'))
  const input = normalizeReceipt(fields)
  const upload = form.get('image')
  if (!upload || typeof upload === 'string' || !upload.size || upload.size > 6 * 1024 * 1024) throw new PayError('تصویر رسید تا ۶ مگابایت لازم است', 422)
  const bytes = Buffer.from(await upload.arrayBuffer()), type = sniffImage(bytes)
  if (!type) throw new PayError('تصویر رسید باید PNG، JPEG یا WebP باشد', 422)
  const filename = `${randomUUID()}.${type.extension}`
  await mkdir(receiptDirectory(), { recursive: true }); await writeFile(join(receiptDirectory(), filename), bytes, { flag: 'wx', mode: 0o600 })
  let saved = false
  try {
    const noticeIds = await payTransaction(async tx => {
      const initial = await collectionFor(tx, id, req)
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id" = ${initial.invoiceId} FOR UPDATE`)
      const row = await collectionFor(tx, id, req)
      if (row.receiptId) return null
      if (!collectionReceiptAvailability(row, new Date()).canSubmit) throw new PayError('این درخواست برای ثبت رسید قابل استفاده نیست', 409)
      const bot = row.invoice.payCollection?.creditCurrency === 'IRR' && row.invoice.payCollection.terminal.channelType === 'BOT'
      const legacyPrincipal = !bot && typeof fields.paidAmountRial === 'string' && latinDigits(fields.paidAmountRial).trim() === row.principalRial.toString()
      const reported = reportedReceiptAmount(fields.paidAmountRial, legacyPrincipal ? row.principalRial : row.collectedRial, bot)
      const amount = reported ?? row.collectedRial
      const receipt = await tx.paymentReceipt.create({ data: { ...input, reportedAmountMinor: bot ? reported : null, paidAt: fields.paidAt ? input.paidAt : null, bankAccountId: row.bankAccountId, invoiceId: row.invoiceId, userId: row.invoice.userId, amountMinor: row.dueMinor, currency: row.currency, image: filename, imageType: type.mimeType, imageDigest: createHash('sha256').update(bytes).digest('hex') } })
      const claim = await tx.payBaleCollection.updateMany({ where: { id, status: 'PENDING', receiptId: null, activeInvoiceId: row.invoiceId }, data: { status: 'UNDER_REVIEW', receiptId: receipt.id, receiptAmountRial: amount } })
      if (claim.count !== 1) throw new PayError('درخواست هم‌زمان تغییر کرده است', 409)
      const owner = await tx.user.findUniqueOrThrow({ where: { id: row.ownerUserId }, select: { id: true, email: true } })
      await auditSystemStrict({ actor: owner, action: 'mobocom-pay.transfer.receipt', targetType: 'mobocom-pay', targetId: id, metadata: { receiptId: receipt.id } }, tx)
      if (!row.invoice.payCollection || amount !== row.collectedRial) return []
      const notices = await tx.payBaleNotice.findMany({
        where: { sourceType: 'SMS', status: 'ORIGINAL_TRANSFER', direction: 'CREDIT',
          bankAccountId: row.bankAccountId, amountMinor: row.collectedRial,
          receivedAt: { gte: row.createdAt, lte: row.expiresAt },
          sourceSentAt: { gte: new Date(Math.max(row.validFrom.getTime(), row.acceptedAt!.getTime())) },
        },
        orderBy: [{ receivedAt: 'asc' }, { id: 'asc' }], take: 8,
        select: { id: true, status: true, direction: true },
      })
      for (const notice of notices) await queueTransferMatch(tx, notice, receipt.id)
      return notices.map(notice => notice.id)
    })
    saved = noticeIds !== null
    if (!saved) await unlink(join(receiptDirectory(), filename)).catch(() => {})
    for (const noticeId of noticeIds ?? []) {
      // Receipt is durable. The queued attempt also covers failure on this fast path.
      const result = await recoverTransferMatch({ noticeId }).catch(() => null)
      if (result?.financialApproval) break
    }
    return baleCheckout(id, req)
  } catch (error) { if (!saved) await unlink(join(receiptDirectory(), filename)).catch(() => {}); throw error }
}

export async function reviewCollectionReceipt(admin: { id: number; email: string; req?: NextRequest }, receiptId: number, action: 'approve' | 'reject', note: string, verifiedReference?: unknown) {
  if (!admin.req) throw new PayError('نشست بررسی‌کننده لازم است', 403)
  const req = admin.req
  return payTransaction(async tx => {
    const initial = await tx.payBaleCollection.findUnique({ where: { receiptId } })
    if (!initial) throw new PayError('رسید پیدا نشد', 404)
    await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id" = ${initial.invoiceId} FOR UPDATE`)
    const row = await tx.payBaleCollection.findUniqueOrThrow({ where: { id: initial.id }, include: { invoice: { include: { payCollection: { include: { merchant: true } } } }, receipt: true, notice: { select: { sourceType: true } } } })
    if (row.invoice.payCollection) await payContext({ ...admin, req }, tx, 'mobocom-pay.manage')
    else if (!await requirePerm(req, 'invoices.manage', tx)) throw new PayError('دسترسی ندارید', 403)
    const selfReview = row.invoice.userId === admin.id || row.invoice.payCollection?.merchant.userId === admin.id
    if (selfReview) await assertOwnPayReceiptReview(tx, req, admin.id)
    if (!row.receipt) throw new PayError('رسید پیدا نشد', 404)
    const paid = row.status === 'PAID' && row.invoice.status === 'PAID'
    if (paid && row.receipt.status !== 'PENDING') return receiptReviewResult(row.receipt.status, true, collectionConfirmation(row))
    if (row.receipt.status !== 'PENDING') throw new PayError('رسید قبلاً بررسی شده است', 409)
    const clean = String(note || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 300)
    if (!paid && action === 'reject' && clean.length < 3) throw new PayError('دلیل رد رسید را بنویسید', 422)
    const trackingCode = !paid && action === 'approve' && row.invoice.payCollection
      ? await approvalReference(tx, row.receipt, verifiedReference)
      : row.receipt.trackingCode
    const claim = await tx.paymentReceipt.updateMany({ where: { id: receiptId, status: 'PENDING' }, data: { status: paid || action === 'approve' ? 'APPROVED' : 'REJECTED', trackingCode, adminNote: clean, reviewedBy: admin.id, reviewedAt: new Date() } })
    if (claim.count !== 1) throw new PayError('رسید هم‌زمان بررسی شده است', 409)
    if (!paid) {
      if (row.status !== 'UNDER_REVIEW' || row.receiptAmountRial === null) throw new PayError('وضعیت درخواست تغییر کرده است', 409)
      if (action === 'approve') await settleTransferCollection(tx, row, { method: 'MANUAL', receiptId, actualRial: row.receiptAmountRial, actor: admin })
      else { const changed = await tx.payBaleCollection.updateMany({ where: { id: row.id, status: 'UNDER_REVIEW', receiptId }, data: { status: 'REVIEW', activeInvoiceId: null, reviewReason: 'RECEIPT_REJECTED' } }); if (changed.count !== 1) throw new PayError('درخواست هم‌زمان تغییر کرده است', 409) }
    }
    await auditSystemStrict({ actor: admin, action: 'mobocom-pay.transfer.receipt-review', targetType: 'mobocom-pay', targetId: row.id, metadata: { receiptId, action: paid ? 'already-paid' : action, selfReview } }, tx)
    if (!paid && action === 'reject' && row.invoice.payCollection) await notifyPayReceiptRejection(tx, row.invoice.payCollection, receiptId)
    return receiptReviewResult(paid || action === 'approve' ? 'APPROVED' : 'REJECTED', paid,
      paid ? collectionConfirmation(row) : action === 'approve' ? { method: 'MANUAL', source: 'STAFF' } : { method: 'NONE', source: '' })
  })
}
