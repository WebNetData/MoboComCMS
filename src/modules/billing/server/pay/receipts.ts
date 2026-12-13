import { createHash, randomUUID } from 'node:crypto'
import { notifyPayReceiptRejection } from './invoice-messages'
import { Prisma } from '@prisma/client'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { normalizeMobile } from '@/modules/sms/domain/sms'
import { decryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { requirePerm } from '@/modules/identity/server/access'
import { isModuleEnabled } from '@/extensions/server/modules'
import { sniffImage } from '@/shared/files/image-type'
import { normalizeReceipt } from '@/modules/billing/domain/card-transfer'
import { readReceiptMultipart, receiptDirectory } from '@/modules/billing/server/card-transfer'
import { markInvoicePaid } from '@/modules/billing/server/billing'
import { PayError } from '@/modules/billing/domain/pay'
import { reference } from '@/modules/billing/domain/pay-policy'
import { requirePayPayer } from './payer'
import { payAudit, payContext, payTransaction, type PayActor } from './context'
import { publicPayment } from './payments'
import { reconcileReference } from './reconcile'
import { collectionProjection, paymentInvoiceFields, paymentView } from './payment-view'
import { paymentConfirmation, receiptReviewResult } from './confirmation'
import { approvalReference } from './receipt-reference'
import { assertOwnPayReceiptReview, canReviewOwnPayReceipt } from './receipt-review-access'
import { reportedReceiptAmount } from '@/modules/billing/domain/pay-receipt-amount'

export async function submitPayReceipt(req: NextRequest, id: string) {
  await requirePayPayer(req, id)
  const auto = await db.payBaleCollection.findFirst({ where: { invoice: { payCollection: { id } }, activeInvoiceId: { not: null } }, select: { id: true } })
  if (auto) return (await import('./bale/collection-receipts')).submitCollectionReceipt(req, auto.id)
  if (!(await rateLimitStrict('pay:receipt:' + id, 6, 3600000)).ok) throw new PayError('تعداد ارسال رسید زیاد است', 429)
  const form = await readReceiptMultipart(req)
  const fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string'))
  const input = normalizeReceipt(fields)
  if (input.trackingCode) input.trackingCode = reference(input.trackingCode)
  const upload = form.get('image')
  if (!upload || typeof upload === 'string' || upload.size < 1 || upload.size > 6 * 1024 * 1024) throw new PayError('تصویر رسید تا ۶ مگابایت لازم است', 422)
  const bytes = Buffer.from(await upload.arrayBuffer()), type = sniffImage(bytes)
  if (!type) throw new PayError('تصویر رسید باید PNG، JPEG یا WebP باشد')
  const filename = `${randomUUID()}.${type.extension}`
  await mkdir(receiptDirectory(), { recursive: true })
  await writeFile(join(receiptDirectory(), filename), bytes, { flag: 'wx', mode: 0o600 })
  try {
    return await payTransaction(async tx => {
      await requirePayPayer(req, id, tx)
      const row = await publicPayment(tx, id), invoice = row.invoice
      if (!invoice || invoice.kind !== 'PAY_COLLECTION' || invoice.status !== 'UNPAID' || row.gatewayAttemptStatus !== 'READY' || !['CARD_TRANSFER', 'MANUAL'].includes(invoice.gateway?.provider || '')) throw new PayError('روش پرداخت برای ارسال رسید آماده نیست', 409)
      if (invoice.gatewayId && await tx.payBaleCollection.count({ where: { invoiceId: invoice.id, gatewayId: invoice.gatewayId } })) {
        throw new PayError('رسید این فاکتور را از صفحهٔ کارت‌به‌کارت با مبلغ یکتا ارسال کنید', 409)
      }
      if (row.status !== 'PENDING' || row.expiresAt <= new Date()) throw new PayError('مهلت یا وضعیت پرداخت تغییر کرده است', 409)
      if (await tx.paymentReceipt.count({ where: { invoiceId: invoice.id, status: 'PENDING' } })) throw new PayError('رسید قبلی در انتظار بررسی است', 409)
      if (input.bankAccountId && input.bankAccountId !== row.bankAccountId) throw new PayError('حساب مقصد با پرداخت مطابقت ندارد')
      if (invoice.gateway?.provider === 'CARD_TRANSFER' &&
        (!row.bankAccount || row.bankAccount.collectionUse !== 'GENERAL' || (!row.bankAccount.active && !row.bankAccount.archivedAt))) throw new PayError('حساب مقصد برای پرداخت دستی آماده نیست', 409)
      const bot = row.creditCurrency === 'IRR' && row.terminal.channelType === 'BOT'
      const reported = reportedReceiptAmount(fields.paidAmountRial, row.totalMinor, bot)
      const receipt = await tx.paymentReceipt.create({ data: { ...input, reportedAmountMinor: bot ? reported : null, paidAt: fields.paidAt ? input.paidAt : null, bankAccountId: invoice.gateway?.provider === 'CARD_TRANSFER' ? row.bankAccountId : null, invoiceId: invoice.id, userId: null, amountMinor: row.totalMinor, currency: 'IRR', image: filename, imageType: type.mimeType, imageDigest: createHash('sha256').update(bytes).digest('hex') } })
      if (input.trackingCode && /^[A-Za-z0-9_-]{6,64}$/.test(input.trackingCode)) {
        const claim = await tx.payPayment.updateMany({ where: { id, status: 'PENDING', transferReference: row.transferReference }, data: { transferReference: input.trackingCode } })
        if (claim.count !== 1) throw new PayError('پرداخت هم‌زمان تغییر کرده است', 409)
        if (row.bankAccountId) await reconcileReference(tx, row.bankAccountId, input.trackingCode)
      }
      await payAudit(tx, { id: row.merchant.userId, email: '' }, 'receipt.submit', id, { receiptId: receipt.id })
      return { id: receipt.id, status: receipt.status }
    })
  } catch (error) { await unlink(join(receiptDirectory(), filename)).catch(() => {}); throw error }
}

/** Shared review entry used by both Finance receipts and the Pay administration surface. */
export async function reviewPayReceiptByStaff(admin: { id: number; email: string; req?: NextRequest }, receiptId: number, action: 'approve' | 'reject', note: string, verifiedReference?: unknown) {
  if (await db.payBaleCollection.findUnique({ where: { receiptId }, select: { id: true } })) return (await import('./bale/collection-receipts')).reviewCollectionReceipt(admin, receiptId, action, note, verifiedReference)
  return payTransaction(async tx => {
    if (!admin.req) throw new PayError('نشست بررسی‌کننده لازم است', 403)
    await payContext({ ...admin, req: admin.req }, tx, 'mobocom-pay.manage')
    const initial = await tx.paymentReceipt.findUnique({ where: { id: receiptId }, select: { invoiceId: true } })
    if (!initial) throw new PayError('رسید پیدا نشد', 404)
    await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id" = ${initial.invoiceId} FOR UPDATE`)
    const receipt = await tx.paymentReceipt.findUnique({ where: { id: receiptId }, include: { invoice: { include: { ...paymentInvoiceFields, payCollection: { include: { merchant: true } } } } } })
    const row = receipt?.invoice.payCollection
    if (!receipt || !row) throw new PayError('رسید در انتظار بررسی پیدا نشد', 409)
    const selfReview = receipt.invoice.userId === admin.id || row.merchant.userId === admin.id
    if (selfReview) await assertOwnPayReceiptReview(tx, admin.req, admin.id)
    const paid = row.status === 'PAID' && receipt.invoice.status === 'PAID'
    const confirmation = paymentConfirmation(row, receipt.invoice.baleCollections[0], receipt.invoice.payments[0]?.raw)
    if (paid && receipt.status !== 'PENDING') return receiptReviewResult(receipt.status, true, confirmation)
    if (receipt.status !== 'PENDING') throw new PayError('رسید قبلاً بررسی شده است', 409)
    if (!paid && action === 'approve' && receipt.reportedAmountMinor !== null && receipt.reportedAmountMinor !== row.totalMinor)
      throw new PayError('رسید اختلاف مبلغ دارد؛ مبلغ واقعی را در تصمیم شارژ کیف پول بررسی کنید.', 409, 'REPORTED_AMOUNT_REVIEW')
    const clean = String(note || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 300)
    if (!paid && action === 'reject' && clean.length < 3) throw new PayError('دلیل رد رسید را بنویسید')
    const trackingCode = !paid && action === 'approve' ? await approvalReference(tx, receipt, verifiedReference) : receipt.trackingCode
    const claim = await tx.paymentReceipt.updateMany({ where: { id: receiptId, status: 'PENDING' }, data: { status: paid || action === 'approve' ? 'APPROVED' : 'REJECTED', trackingCode, adminNote: clean, reviewedBy: admin.id, reviewedAt: new Date() } })
    if (claim.count !== 1) throw new PayError('رسید هم‌زمان بررسی شده است', 409)
    if (!paid && action === 'approve') {
      const paid = await markInvoicePaid({ invoiceId: receipt.invoiceId, gatewayId: receipt.invoice.gatewayId, amount: row.totalMinor.toString(), provider: row.gatewayAttemptProvider, providerTxnId: trackingCode, raw: { source: 'pay-receipt', receiptId, by: admin.id } }, tx)
      if (!paid.ok) throw new PayError(paid.message || 'ثبت پرداخت انجام نشد', 409)
    }
    await payAudit(tx, admin, 'receipt.' + action, row.id, { receiptId, note: clean, alreadyPaid: paid, selfReview })
    if (!paid && action === 'reject') await notifyPayReceiptRejection(tx, row, receiptId)
    return receiptReviewResult(paid || action === 'approve' ? 'APPROVED' : 'REJECTED', paid,
      paid ? confirmation : action === 'approve' ? { method: 'MANUAL', source: 'STAFF' } : { method: 'NONE', source: '' })
  })
}
export async function reviewPayReceipt(actor: PayActor, input: Record<string, unknown>) {
  await payTransaction(tx => payContext(actor, tx, 'mobocom-pay.manage'))
  const id = Number(input.id), action = input.action
  if (!Number.isSafeInteger(id) || id < 1 || (action !== 'approve' && action !== 'reject')) throw new PayError('درخواست معتبر نیست')
  return reviewPayReceiptByStaff(actor, id, action, String(input.note || ''), input.trackingCode)
}
export async function payReceipts(actor: PayActor, receiptIds?: number[], query?: { status?: string; page: number }) {
  return payTransaction(async tx => {
    await payContext(actor, tx, 'mobocom-pay.manage')
    const canReadPhone = !actor.machine && await canReviewOwnPayReceipt(tx, actor.req, actor.id)
    const scope = { invoice: { kind: 'PAY_COLLECTION', payCollection: { isNot: null } } } satisfies Prisma.PaymentReceiptWhereInput
    const grouped = query && !receiptIds ? await tx.paymentReceipt.groupBy({ by: ['status'], where: scope, _count: { _all: true } }) : []
    const counts = Object.fromEntries(grouped.map(row => [row.status, row._count._all])) as Record<string, number>
    const total = query?.status ? counts[query.status] ?? 0 : grouped.reduce((sum, row) => sum + row._count._all, 0)
    const pages = Math.max(1, Math.ceil(total / 25))
    const page = Math.min(query?.page ?? 1, pages)
    const rows = await tx.paymentReceipt.findMany({
      where: { ...scope, ...(receiptIds ? { id: { in: receiptIds } } : query?.status ? { status: query.status } : {}) },
      orderBy: [{ createdAt: query?.status === 'PENDING' ? 'asc' : 'desc' }, { id: query?.status === 'PENDING' ? 'asc' : 'desc' }],
      skip: query && !receiptIds ? (page - 1) * 25 : undefined, take: receiptIds?.length || (query ? 25 : 100), include: { autoCollection: { select: { receiptAmountRial: true } }, invoice: { include: { ...collectionProjection.select, payCollection: { include: { merchant: true } } } } } })
    const paymentIds = rows.flatMap(r => r.invoice.payCollection ? [r.invoice.payCollection.id] : [])
    const [bots, resolutions] = await Promise.all([
      tx.payBotDelivery.findMany({ where: { paymentId: { in: paymentIds }, deliveryAction: 'ORDER', orderType: { in: ['purchase','renewal','balance_increase'] } }, select: { paymentId: true, orderType: true } }),
      tx.payWalletResolution.findMany({ where: { originalPaymentId: { in: paymentIds } }, include: { delivery: { select: { status: true } } } }),
    ])
    const botPayments = new Map(bots.map(b => [b.paymentId,b.orderType])), resolved = new Map(resolutions.map(x => [x.originalPaymentId, x]))
    const readIds = new Set<string>()
    const items = rows.flatMap(r => {
      const row = r.invoice.payCollection
      if (!row) return []
      const view = paymentView({ ...row, invoice: r.invoice })
      const resolution = resolved.get(row.id)
      let payerPhone = ''
      if (canReadPhone && r.status === 'PENDING' && row.payerVerifiedAt && row.payerPhoneCiphertext) {
        try { payerPhone = normalizeMobile(decryptPanelCredential(row.payerPhoneCiphertext)) } catch { /* Legacy key unavailable. */ }
        if (payerPhone) readIds.add(row.id)
      }
      const walletFields = { ...(payerPhone && { payerPhone }), botTopUp: botPayments.get(row.id) === 'balance_increase', originalAmountRial: row.amountMinor.toString(), canWalletResolve: row.status === 'PENDING' && row.creditCurrency === 'IRR' && botPayments.has(row.id),
        ...(resolution ? { walletResolution: { resolutionMode: resolution.resolutionMode, settlementPaymentId: resolution.settlementPaymentId, receivedRial: resolution.receivedRial.toString(), customerCreditRial: resolution.customerCreditRial.toString(), merchantCreditRial: resolution.merchantCreditRial.toString(), deliveryStatus: resolution.delivery.status } } : {}) }
      return [{ ...walletFields, id: r.id, hasImage: Boolean(r.image), paymentId: row.id, merchantName: row.merchant.name, externalId: row.externalId, totalRial: view.customerAmountRial || r.amountMinor.toString(), reportedRial: (r.autoCollection?.receiptAmountRial ?? r.reportedAmountMinor ?? r.amountMinor).toString(), status: r.status, trackingCode: r.trackingCode, payerName: r.payerName, phoneLast4: row.payerPhoneLast4, adminNote: r.adminNote, createdAt: r.createdAt.toISOString(), paymentStatus: view.status, confirmation: view.confirmation, feeRial: view.feeRial, netRial: view.creditRial, creditAmount: view.creditAmount, creditCurrency: view.creditCurrency, platformFeeRial: view.platformFeeRial }]
    })
    if (readIds.size) await payAudit(tx, actor, 'receipt.payer-phone.read', 'review', { paymentIds: [...readIds] })
    return { counts, total, page, pages, items }
  })
}
export async function payReceiptImage(req: NextRequest, receiptId: number, paymentId?: string) {
  if (!Number.isSafeInteger(receiptId) || receiptId < 1) throw new PayError('رسید پیدا نشد', 404)
  if (!(await isModuleEnabled('mobocom-pay'))) throw new PayError('درگاه غیرفعال است', 404)
  const row = await db.paymentReceipt.findUnique({ where: { id: receiptId }, include: { invoice: { select: { kind: true, payCollection: { select: { id: true } } } } } })
  if (!row || row.invoice.kind !== 'PAY_COLLECTION' || !row.invoice.payCollection) throw new PayError('رسید پیدا نشد', 404)
  if (paymentId) { if (row.invoice.payCollection.id !== paymentId) throw new PayError('رسید پیدا نشد', 404); await requirePayPayer(req, paymentId) }
  else if (!await requirePerm(req, 'mobocom-pay.manage')) throw new PayError('دسترسی ندارید', 403)
  if (!/^[0-9a-f-]{36}\.(png|jpg|webp)$/.test(row.image)) throw new PayError('تصویر پیدا نشد', 404)
  const bytes = await readFile(join(receiptDirectory(), row.image)).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new PayError('فایل تصویر رسید پیدا نشد', 404)
    throw error
  })
  return new Response(new Uint8Array(bytes), { headers: { 'content-type': row.imageType, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } })
}
