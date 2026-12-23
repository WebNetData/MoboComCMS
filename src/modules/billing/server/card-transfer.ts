import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import type { NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { auditAdminStrict, type AdminAuditInput } from '@/platform/audit/server'
import { payTransaction } from '@/modules/billing/server/pay/context'
import { paySettings } from '@/modules/billing/server/pay/settings'
import { db } from '@/platform/database/prisma'
import { rateLimitHit } from '@/platform/http/rate-limit'
import { logEvent } from '@/platform/observability/logger'
import { sniffImage } from '@/shared/files/image-type'
import { normalizeCurrency, toMinor } from '@/shared/money'
import { invoiceDueMinor } from '@/modules/billing/server/billing'
import { settleInvoiceManually } from '@/modules/billing/server/settle'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { normalizeBankAccount, normalizeReceipt, TransferError } from '@/modules/billing/domain/card-transfer'
import { autoTransferConfig } from '@/modules/billing/domain/auto-transfer'
import { PayError } from '@/modules/billing/domain/pay'

// Card-to-card / bank transfer payments. The customer uploads a receipt on the
// invoice page; staff approve it (which settles the invoice through the same
// path as "mark paid") or reject it with a reason the customer can see.

const MAX_IMAGE_BYTES = 6 * 1024 * 1024
const MAX_REQUEST_BYTES = 8 * 1024 * 1024
export const receiptDirectory = () => join(process.cwd(), 'storage', 'receipts')

// ------------------------------------------------------------------ bank accounts

export const listBankAccounts = (activeOnly = false) =>
  db.bankAccount.findMany({ where: { archivedAt: null, ...(activeOnly && { active: true, collectionUse: 'GENERAL' }) }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })

export const listArchivedBankAccounts = () => db.bankAccount.findMany({
  where: { removedAt: null, archivedAt: { not: null } },
  select: { id: true, bankName: true, holderName: true, cardNumber: true, accountNumber: true, sheba: true },
  orderBy: [{ archivedAt: 'desc' }, { id: 'desc' }],
})

export function restoreBankAccount(id: number, audit: Pick<AdminAuditInput, 'req' | 'actor'>) {
  return payTransaction(async tx => {
    const restored = await tx.bankAccount.updateMany({ where: { id, removedAt: null, archivedAt: { not: null }, active: false }, data: { archivedAt: null } })
    if (restored.count !== 1) throw new TransferError('حساب بایگانی‌شده پیدا نشد؛ فهرست را به‌روز کنید.', 409)
    await auditAdminStrict({ ...audit, action: 'bank_account.restore', targetType: 'BankAccount', targetId: id, metadata: {} }, tx)
    return { id }
  })
}

export async function saveBankAccount(input: Record<string, unknown>, audit?: Pick<AdminAuditInput, 'req' | 'actor'>) {
  const id = Number(input.id)
  if (Number.isSafeInteger(id) && id > 0) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await db.$transaction(async tx => {
          await tx.$queryRaw(Prisma.sql`SELECT id FROM "BankAccount" WHERE id = ${id} FOR UPDATE`)
          const previous = await tx.bankAccount.findUnique({ where: { id } })
          if (!previous) throw new TransferError('حساب بانکی پیدا نشد', 404)
          if (input.revision !== undefined && previous.updatedAt.toISOString() !== input.revision)
            throw new TransferError('حساب تغییر کرده است. آخرین نسخه را باز کنید.', 409, 'PAY_BANK_ACCOUNT_STALE')
          if (previous.archivedAt) throw new TransferError('این حساب بایگانی شده است؛ ابتدا آن را از بخش حساب‌های بایگانی‌شده برگردانید.', 409)
          const data = normalizeBankAccount({ ...input, collectionUse: input.collectionUse === undefined ? previous.collectionUse : input.collectionUse })
          const purposeChanged = data.collectionUse !== previous.collectionUse
          if (purposeChanged && data.collectionUse === 'MOBOCOM_PAY' && input.dedicatedConfirmed !== true)
            throw new TransferError('اختصاصی بودن حساب را صریحاً تأیید کنید', 422)
          const identityChanged = previous.cardNumber !== data.cardNumber || previous.sheba !== data.sheba || previous.accountNumber !== data.accountNumber
          if (identityChanged && previous.collectionUse === 'MOBOCOM_PAY')
            throw new TransferError('برای اصلاح شماره‌های حساب اختصاصی، نسخهٔ اصلاح‌شدهٔ حساب را ثبت کنید.', 409, 'PAY_BANK_ACCOUNT_IDENTITY_LOCKED')
          if (identityChanged &&
            (await tx.payTerminal.count({ where: { bankAccountId: id } }) ||
              await tx.payWalletResolution.count({ where: { bankAccountId: id } }) ||
              await tx.payBankReplacementSchedule.count({ where: { OR: [{ fromBankId: id }, { toBankId: id }] } }) ||
              await tx.paymentReceipt.count({ where: { bankAccountId: id } }) || await tx.payPayment.count({ where: { OR: [{ bankAccountId: id }, { assignedBankAccountId: id }] } }) || await tx.paySmsSource.count({ where: { bankAccountId: id } }) || await tx.payBankEvent.count({ where: { bankAccountId: id } }) || await tx.payBaleNotice.count({ where: { bankAccountId: id } }) || await tx.payBaleCollection.count({ where: { bankAccountId: id } })))
            throw new TransferError('این حساب سابقهٔ دریافت دارد. برای اصلاح شماره‌ها نسخهٔ اصلاح‌شدهٔ حساب را ثبت کنید.', 409, 'PAY_BANK_ACCOUNT_IDENTITY_LOCKED')
          const updated = await tx.bankAccount.update({ where: { id }, data })
          if (purposeChanged && audit) await auditAdminStrict({
            ...audit, action: 'bank_account.change_purpose', targetType: 'BankAccount', targetId: id,
            metadata: { from: previous.collectionUse, to: updated.collectionUse },
          }, tx)
          return updated
        }, { isolationLevel: 'Serializable' })
      } catch (error) {
        if ((error as { code?: string }).code !== 'P2034' || attempt >= 2) throw error
      }
    }
  }
  const data = normalizeBankAccount(input)
  if (data.collectionUse === 'MOBOCOM_PAY' && input.dedicatedConfirmed !== true) throw new TransferError('اختصاصی بودن حساب را صریحاً تأیید کنید', 422)
  return db.bankAccount.create({ data })
}

type BankRemoval = 'legacy' | 'retire' | 'archive' | 'permanent' | 'remove'

export function setBankAccountSms(id: number, enabled: boolean, audit: Pick<AdminAuditInput, 'req' | 'actor'>) {
  return payTransaction(async tx => {
    const changed = await tx.bankAccount.updateMany({
      where: { id, archivedAt: null, smsAutoVerify: !enabled },
      data: { smsAutoVerify: enabled },
    })
    const account = await tx.bankAccount.findFirst({ where: { id, archivedAt: null } })
    if (!account) throw new TransferError('حساب در فهرست دریافت پیدا نشد', 404)
    if (changed.count) await auditAdminStrict({
      ...audit, action: 'bank_account.sms_automatic', targetType: 'BankAccount', targetId: id,
      metadata: { enabled },
    }, tx)
    return { id, smsAutoVerify: account.smsAutoVerify }
  })
}

export function setBankAccountRotation(id: number, enabled: boolean, revision: Date, audit: Pick<AdminAuditInput, 'req' | 'actor'>) {
  return payTransaction(async tx => {
    const available = { id, archivedAt: null, removedAt: null }
    const automaticRoutingPaused = !enabled
    const changed = await tx.bankAccount.updateMany({
      where: { ...available, updatedAt: revision, automaticRoutingPaused: enabled },
      data: { automaticRoutingPaused },
    })
    if (!changed.count) {
      const current = await tx.bankAccount.findFirst({
        where: available, select: { updatedAt: true, automaticRoutingPaused: true },
      })
      if (!current) throw new TransferError('حساب در فهرست دریافت پیدا نشد', 404)
      if (+current.updatedAt !== +revision || current.automaticRoutingPaused !== automaticRoutingPaused)
        throw new TransferError('حساب تغییر کرده است. آخرین نسخه را باز کنید.', 409, 'PAY_BANK_ACCOUNT_STALE')
      return { id, automaticRoutingPaused }
    }

    await auditAdminStrict({
      ...audit, action: 'bank_account.automatic_rotation', targetType: 'BankAccount', targetId: id,
      metadata: { enabled },
    }, tx)
    return { id, automaticRoutingPaused }
  })
}

export function retireBankAccount(id: number, audit?: Pick<AdminAuditInput, 'req' | 'actor'>, mode: BankRemoval | boolean = 'legacy') {
  const action = typeof mode === 'boolean' ? mode ? 'retire' : 'legacy' : mode
  return payTransaction(tx => retireBankAccountInTransaction(tx, id, action, audit))
}

async function retireBankAccountInTransaction(tx: Prisma.TransactionClient, id: number, mode: BankRemoval, audit?: Pick<AdminAuditInput, 'req' | 'actor'>) {
    await tx.$queryRaw(Prisma.sql`SELECT id FROM "BankAccount" WHERE id = ${id} FOR UPDATE`)
    const account = await tx.bankAccount.findUnique({ where: { id }, select: { active: true, archivedAt: true, removedAt: true } })
    if (account?.removedAt) return { id, removed: true, deactivated: true, archived: false }
    if (!account || account.archivedAt && mode !== 'permanent' && mode !== 'remove') return { id, deactivated: Boolean(account), archived: Boolean(account) }

    const now = new Date()
    const destination = { OR: [{ bankAccountId: id }, { assignedBankAccountId: id }] }
    const [pendingReceipt, openPayment, openCollection] = await Promise.all([
      tx.paymentReceipt.findFirst({ where: { bankAccountId: id, status: 'PENDING', invoice: { status: 'UNPAID' } }, select: { id: true } }),
      tx.payPayment.findFirst({ where: { ...destination, status: 'PENDING', expiresAt: { gt: now } }, select: { id: true } }),
      tx.payBaleCollection.findFirst({
        where: { bankAccountId: id, invoice: { status: 'UNPAID' }, OR: [
          { status: 'PENDING', expiresAt: { gt: now } },
          { status: 'UNDER_REVIEW' },
          { status: 'REVIEW', OR: [{ noticeId: null }, { notice: { OR: [{ transferReview: null }, { transferReview: { status: 'OPEN' } }] } }] },
          { transferReviews: { some: { status: 'OPEN' } } },
        ] },
        select: { id: true },
      }),
    ])
    const pendingWork = Boolean(pendingReceipt || openPayment || openCollection)
    if (pendingWork && mode === 'legacy') {
      throw new TransferError('ابتدا پرداخت‌ها یا رسیدهای باز این حساب را تکمیل کنید، سپس حساب را حذف کنید', 409, 'PAY_BANK_ACCOUNT_IN_USE')
    }
    if (mode === 'remove') {
      // Financial records and pinned destinations retain their original foreign keys.
      const pinnedTerminals = await tx.payTerminal.count({ where: { bankAccountId: id, archivedAt: null } })
      await tx.bankAccount.updateMany({
        where: { id, removedAt: null },
        data: { active: false, archivedAt: account.archivedAt ?? now, removedAt: now, smsAutoVerify: false },
      })
      await tx.paySmsSource.updateMany({ where: { bankAccountId: id, active: true }, data: { active: false, version: { increment: 1 } } })
      if (audit) await auditAdminStrict({
        ...audit, action: 'bank_account.remove', targetType: 'BankAccount', targetId: id,
        metadata: { pinnedTerminals, pendingWork },
      }, tx)
      return { id, removed: true, archived: false, deactivated: true, pendingWork, pinnedTerminals }
    }
    const [receipts, payments, assignedPayments, events, notices, collections, sources, terminals, resolutions, replacements, gateways, pay] = await Promise.all([
      tx.paymentReceipt.count({ where: { bankAccountId: id } }),
      tx.payPayment.count({ where: { bankAccountId: id } }),
      tx.payPayment.count({ where: { assignedBankAccountId: id } }),
      tx.payBankEvent.count({ where: { bankAccountId: id } }),
      tx.payBaleNotice.count({ where: { bankAccountId: id } }),
      tx.payBaleCollection.count({ where: { bankAccountId: id } }),
      tx.paySmsSource.count({ where: { bankAccountId: id } }),
      tx.payTerminal.count({ where: { bankAccountId: id } }),
      tx.payWalletResolution.count({ where: { bankAccountId: id } }),
      tx.payBankReplacementSchedule.count({ where: { OR: [{ fromBankId: id }, { toBankId: id }] } }),
      tx.gateway.findMany({ where: { provider: { in: ['CARD_TRANSFER', 'MOBOCOM_PAY'] } }, select: { config: true } }),
      paySettings.read(tx),
    ])
    const pinned = Boolean(assignedPayments || notices || collections || sources || terminals)
    const gatewayPinned = gateways.some(({ config }) => {
      try { return autoTransferConfig(config).autoBankAccountId === id }
      catch (error) {
        if (error instanceof PayError) return false
        throw error
      }
    })
    const deactivated = pinned || Boolean(receipts || payments || events || resolutions || replacements || gatewayPinned || pay.bankAccountIds.includes(id))
    if (mode === 'permanent' && deactivated)
      throw new TransferError('این حساب به سوابق یا تنظیمات دریافت متصل است. برای خروج از فهرست دریافت، آن را بایگانی کنید.', 409, 'PAY_BANK_ACCOUNT_IN_USE')
    const archived = mode === 'archive' || pinned || mode === 'retire' && (deactivated || pendingWork)
    if (!archived && deactivated && !account.active) return { id, deactivated, archived }
    if (archived) {
      // Keep pinned payments and configuration references. A replacement account
      // has its own routing and sources and must be selected explicitly.
      await tx.bankAccount.updateMany({ where: { id, archivedAt: null }, data: { active: false, archivedAt: now } })
      await tx.paySmsSource.updateMany({ where: { bankAccountId: id, active: true }, data: { active: false, version: { increment: 1 } } })
    } else if (deactivated) {
      await tx.bankAccount.updateMany({ where: { id, active: true }, data: { active: false } })
    } else {
      await tx.bankAccount.deleteMany({ where: { id } })
    }
    if (audit) await auditAdminStrict({
      ...audit, action: archived ? 'bank_account.archive' : deactivated ? 'bank_account.deactivate' : 'bank_account.delete',
      targetType: 'BankAccount', targetId: id,
      metadata: { pinnedTerminals: terminals, pendingWork },
    }, tx)
    return { id, deactivated, archived, pendingWork, pinnedTerminals: terminals }
}

export function registerCorrectedBankAccount(id: number, input: Record<string, unknown>, audit: Pick<AdminAuditInput, 'req' | 'actor'>) {
  return payTransaction(async tx => {
    await tx.$queryRaw(Prisma.sql`SELECT id FROM "BankAccount" WHERE id = ${id} FOR UPDATE`)
    const previous = await tx.bankAccount.findUnique({ where: { id } })
    if (!previous || previous.archivedAt || previous.updatedAt.toISOString() !== input.revision)
      throw new TransferError('این حساب تغییر کرده است. آخرین نسخه را از فهرست باز کنید.', 409, 'PAY_BANK_ACCOUNT_STALE')
    const data = normalizeBankAccount({ ...input, collectionUse: previous.collectionUse, active: false })
    if (data.cardNumber === previous.cardNumber && data.sheba === previous.sheba && data.accountNumber === previous.accountNumber)
      throw new TransferError('برای ثبت نسخهٔ اصلاح‌شده، دست‌کم یکی از شناسه‌های بانکی را تغییر دهید.', 422)
    const { pendingWork, pinnedTerminals } = await retireBankAccountInTransaction(tx, id, 'archive', audit)
    const account = await tx.bankAccount.create({ data })
    await auditAdminStrict({ ...audit, action: 'bank_account.register_correction', targetType: 'BankAccount', targetId: account.id, metadata: { replacedAccountId: id } }, tx)
    return { account, replacedAccountId: id, pendingWork, pinnedTerminals }
  })
}

// ------------------------------------------------------------------ receipts

export async function readReceiptMultipart(req: NextRequest) {
  const contentType = req.headers.get('content-type') || ''
  if (!contentType.toLowerCase().startsWith('multipart/form-data')) throw new TransferError('فرم رسید معتبر نیست')
  if (Number(req.headers.get('content-length')) > MAX_REQUEST_BYTES) throw new TransferError('حجم تصویر رسید بیش از ۶ مگابایت است', 413)
  const reader = req.body?.getReader()
  if (!reader) throw new TransferError('فرم رسید دریافت نشد')
  const chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    const part = await reader.read()
    if (part.done) break
    size += part.value.byteLength
    if (size > MAX_REQUEST_BYTES) { await reader.cancel(); throw new TransferError('حجم تصویر رسید بیش از ۶ مگابایت است', 413) }
    chunks.push(part.value)
  }
  try { return await new Response(Buffer.concat(chunks), { headers: { 'content-type': contentType } }).formData() }
  catch { throw new TransferError('فرم رسید معتبر نیست') }
}

/** Customer submits a transfer receipt for one of their unpaid card-transfer invoices. */
export async function submitReceipt(req: NextRequest, userId: number, invoiceNumber: string) {
  const auto = await db.payBaleCollection.findFirst({ where: { invoice: { number: invoiceNumber, userId }, activeInvoiceId: { not: null } }, select: { id: true } })
  if (auto) return (await import('@/modules/billing/server/pay/bale/collection-receipts')).submitCollectionReceipt(req, auto.id)
  if (!rateLimitHit(`receipt:${userId}`, 6, 60 * 60_000).ok) throw new TransferError('تعداد ارسال رسید زیاد است؛ کمی بعد دوباره تلاش کنید', 429)
  const invoice = await db.invoice.findUnique({ where: { number: invoiceNumber }, include: { gateway: { select: { provider: true } } } })
  if (!invoice || invoice.userId !== userId) throw new TransferError('فاکتور پیدا نشد', 404)
  if (invoice.status !== 'UNPAID') throw new TransferError('این فاکتور در انتظار پرداخت نیست', 409)
  if (invoice.gateway?.provider !== 'CARD_TRANSFER') throw new TransferError('پرداخت این فاکتور با کارت به کارت نیست', 409)
  if (await db.paymentReceipt.count({ where: { invoiceId: invoice.id, status: 'PENDING' } })) throw new TransferError('رسید قبلی شما در انتظار بررسی است', 409)

  const form = await readReceiptMultipart(req)
  const fields = Object.fromEntries([...form.entries()].filter(([, value]) => typeof value === 'string')) as Record<string, string>
  const receipt = normalizeReceipt(fields)
  if (receipt.bankAccountId && !await db.bankAccount.count({ where: { id: receipt.bankAccountId, active: true, collectionUse: 'GENERAL' } })) throw new TransferError('حساب مقصد معتبر نیست')

  const upload = form.get('image')
  if (!upload || typeof upload === 'string' || !upload.size) throw new TransferError('تصویر رسید را بارگذاری کنید')
  if (upload.size > MAX_IMAGE_BYTES) throw new TransferError('حجم تصویر رسید بیش از ۶ مگابایت است', 413)
  const bytes = Buffer.from(await upload.arrayBuffer())
  const type = sniffImage(bytes)
  if (!type) throw new TransferError('تصویر رسید باید PNG، JPEG یا WebP باشد')

  const currency = normalizeCurrency(invoice.currency)
  const dueMinor = invoiceDueMinor({ totalMinor: invoice.totalMinor || toMinor(invoice.total, currency), walletAppliedMinor: invoice.walletAppliedMinor })
  const filename = `${randomUUID()}.${type.extension}`
  await mkdir(receiptDirectory(), { recursive: true })
  await writeFile(join(receiptDirectory(), filename), bytes, { flag: 'wx', mode: 0o600 })
  try {
    const row = await payTransaction(async tx => {
      if (receipt.bankAccountId && !(await tx.$queryRaw<{ id: number }[]>(Prisma.sql`
        SELECT id FROM "BankAccount" WHERE id = ${receipt.bankAccountId} AND active AND "collectionUse" = 'GENERAL' FOR SHARE
      `)).length) throw new TransferError('حساب مقصد معتبر نیست')
      return tx.paymentReceipt.create({
        data: { ...receipt, invoiceId: invoice.id, userId, amountMinor: dueMinor, currency, image: filename, imageType: type.mimeType },
      })
    })
    logEvent('info', 'receipt.submitted', { receiptId: row.id, invoiceId: invoice.id, userId })
    void import('@/modules/sms/server/sms').then(({ notifyAdmins }) => notifyAdmins('ADMIN_RECEIPT', { invoice: invoice.number, amount: dueMinor.toString(), currency }))
      .catch((error) => logEvent('error', 'sms.admin_failed', { error }))
    return row
  } catch (error) {
    await unlink(join(receiptDirectory(), filename)).catch(() => {})
    throw error
  }
}

/** Approve (settle the invoice) or reject (tell the customer why). */
export async function reviewReceipt(admin: { id: number; email: string; req?: NextRequest }, receiptId: number, action: 'approve' | 'reject', note: string, verifiedReference?: unknown) {
  if (await db.payBaleCollection.findUnique({ where: { receiptId }, select: { id: true } })) return (await import('@/modules/billing/server/pay/bale/collection-receipts')).reviewCollectionReceipt(admin, receiptId, action, note, verifiedReference)
  const collection = await db.paymentReceipt.findUnique({ where: { id: receiptId }, select: { invoice: { select: { kind: true } } } })
  if (collection?.invoice.kind === 'PAY_COLLECTION') return (await import('@/modules/billing/server/pay')).reviewPayReceiptByStaff(admin, receiptId, action, note, verifiedReference)
  const receipt = await db.paymentReceipt.findUnique({ where: { id: receiptId }, include: { invoice: { select: { id: true, number: true, userId: true, status: true } } } })
  if (!receipt) throw new TransferError('رسید پیدا نشد', 404)
  if (receipt.userId === null) throw new TransferError('رسید بدون صاحب باید در درگاه پرداخت بررسی شود', 409)
  if (receipt.status !== 'PENDING') throw new TransferError('این رسید قبلاً بررسی شده است', 409)
  const adminNote = String(note || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 300)
  if (action === 'reject' && adminNote.length < 3) throw new TransferError('دلیل رد رسید را بنویسید تا به مشتری نمایش داده شود')

  // Claim the receipt first so two admins can't settle it twice.
  const claimed = await db.paymentReceipt.updateMany({
    where: { id: receipt.id, status: 'PENDING' },
    data: { status: action === 'approve' ? 'APPROVED' : 'REJECTED', adminNote, reviewedBy: admin.id, reviewedAt: new Date() },
  })
  if (claimed.count !== 1) throw new TransferError('این رسید قبلاً بررسی شده است', 409)

  if (action === 'reject') {
    await createInboxEvent({
      userId: receipt.userId, kind: 'RECEIPT_REJECTED', dedupeKey: `receipt:${receipt.id}:rejected`,
      titleEn: 'Payment receipt rejected', titleFa: 'رسید پرداخت تأیید نشد',
      bodyEn: `Receipt for invoice ${receipt.invoice.number} was rejected: ${adminNote}`,
      bodyFa: `رسید فاکتور ${receipt.invoice.number} تأیید نشد: ${adminNote}`,
      href: `/invoice/${encodeURIComponent(receipt.invoice.number)}`,
    }).catch((error) => logEvent('error', 'inbox.receipt_failed', { receiptId: receipt.id, error }))
    return { status: 'REJECTED' as const }
  }

  const settled = await settleInvoiceManually({
    invoiceId: receipt.invoiceId,
    // A receipt without a tracking code still leaves a reference that leads back to it.
    providerTxnId: receipt.trackingCode || `receipt-${receipt.id}`,
    raw: { source: 'receipt', receiptId: receipt.id, by: admin.email, method: receipt.method, payerBank: receipt.payerBank, payerCard: receipt.payerCard },
  })
  if (!settled.ok) {
    // Settlement refused (e.g. out of stock): put the receipt back in the queue.
    await db.paymentReceipt.update({ where: { id: receipt.id }, data: { status: 'PENDING', reviewedBy: null, reviewedAt: null } })
    throw new TransferError(settled.message, settled.status)
  }
  return { status: 'APPROVED' as const, warning: settled.warning }
}

/** Receipt image bytes for its owner or staff. */
export async function receiptImage(receiptId: number, viewer: { id: number; staff: boolean }) {
  const receipt = await db.paymentReceipt.findUnique({ where: { id: receiptId }, select: { userId: true, image: true, imageType: true } })
  if (!receipt || (!viewer.staff && receipt.userId !== viewer.id)) return null
  if (!/^[0-9a-f-]{36}\.(png|jpg|webp)$/.test(receipt.image) || !['image/png', 'image/jpeg', 'image/webp'].includes(receipt.imageType)) return null
  try { return { bytes: await readFile(join(receiptDirectory(), receipt.image)), type: receipt.imageType } } catch { return null }
}
