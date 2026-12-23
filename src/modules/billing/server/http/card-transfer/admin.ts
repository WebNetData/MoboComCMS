import { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { err, ok } from '@/platform/http/response'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { auditAdmin } from '@/platform/audit/server'
import { actorHasFullAccess } from '@/modules/identity/server/staff-guard'
import { requirePerm } from '@/modules/identity/server/access'
import { bankSettingsImpact } from '@/modules/billing/server/pay/settings-impact'
import { paySettings, setSharedReceivingAccount } from '@/modules/billing/server/pay/settings'
import { PayError } from '@/modules/billing/domain/pay'
import { TransferError } from '@/modules/billing/domain/card-transfer'
import { listArchivedBankAccounts, listBankAccounts, registerCorrectedBankAccount, restoreBankAccount, reviewReceipt, saveBankAccount, retireBankAccount, setBankAccountRotation, setBankAccountSms } from '@/modules/billing/server/card-transfer'

const fail = (error: unknown) => error instanceof TransferError ? err(error.message, error.status) : err(error instanceof Error ? error.message : 'failed', 400)

// ------------------------------------------------------------ bank accounts (gateways.manage)

export async function GET_accounts(req: NextRequest) {
  const admin = await requirePerm(req, 'gateways.manage')
  if (!admin) return err('forbidden', 403)
  const id = req.nextUrl.searchParams.get('impact')
  if (id !== null) {
    const purpose = req.nextUrl.searchParams.get('purpose')
    if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647 || (purpose !== 'GENERAL' && purpose !== 'MOBOCOM_PAY'))
      return err('حساب یا کاربرد پیشنهادی معتبر نیست', 422)
    try {
      const response = ok({ ok: true, data: await bankSettingsImpact({ id: admin.id, email: admin.email, req }, Number(id), purpose) })
      response.headers.set('Cache-Control', 'private, no-store')
      return response
    } catch (error) {
      if (error instanceof PayError) return err(error.message, error.status)
      throw error
    }
  }
  const [accounts, archived, usage, payAdmin] = await Promise.all([
    listBankAccounts(),
    listArchivedBankAccounts(),
    db.paymentReceipt.groupBy({ by: ['bankAccountId'], where: { status: 'APPROVED' }, _count: { _all: true }, _sum: { amountMinor: true } }),
    requirePerm(req, 'mobocom-pay.manage'),
  ])
  const canManageSms = payAdmin?.id === admin.id
  const sharedAccountIds = canManageSms ? (await paySettings.read()).bankAccountIds : []
  return ok({ canDrain: actorHasFullAccess(admin), canManageSms, sharedAccountIds, archivedAccounts: archived.map(({ id, bankName, holderName, cardNumber, accountNumber, sheba }) => ({
    id, bankName, holderName,
    suffix: (cardNumber || accountNumber || sheba).replace(/\D/g, '').slice(-4),
  })), accounts: accounts.map((account) => {
    const used = usage.find((row) => row.bankAccountId === account.id)
    return { ...account, approvedCount: used?._count._all || 0, approvedMinor: (used?._sum.amountMinor || 0n).toString() }
  }) })
}

export async function SAVE_account(req: NextRequest) {
  const admin = await requirePerm(req, 'gateways.manage')
  if (!admin) return err('forbidden', 403)
  const origin = req.headers.get('origin')
  if (!origin || !originIsThisSite(origin, req.headers.get('host'))) return err('مبدأ درخواست معتبر نیست', 403)
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return err('اطلاعات حساب معتبر نیست')
  try {
    if (Object.hasOwn(body, 'receivingRule')) {
      if ((await requirePerm(req, 'mobocom-pay.manage'))?.id !== admin.id)
        return err('تغییر روش دریافت حساب به مجوز مدیریت موبوکام‌پی نیاز دارد', 403)
      const rotation = body.receivingRule === 'rotation'
      if (req.method !== 'PATCH' || Object.keys(body).length !== (rotation ? 4 : 3) || !Number.isSafeInteger(body.id) || body.id <= 0 ||
          body.id > 2147483647 || typeof body.enabled !== 'boolean' || !['sms', 'shared', 'rotation'].includes(body.receivingRule))
        return err('درخواست تنظیم روش دریافت حساب معتبر نیست', 422)
      if (rotation) {
        const revision = typeof body.revision === 'string' ? new Date(body.revision) : null
        if (!revision || !Number.isFinite(+revision) || revision.toISOString() !== body.revision)
          return err('نسخهٔ حساب بانکی معتبر نیست', 422)
        return ok(await setBankAccountRotation(body.id, body.enabled, revision, { req, actor: admin }))
      }
      const update = body.receivingRule === 'sms' ? setBankAccountSms : setSharedReceivingAccount
      return ok(await update(body.id, body.enabled, { req, actor: admin }))
    }
    if (body.restore === true) {
      if (req.method !== 'PATCH' || !Number.isSafeInteger(body.id) || body.id <= 0) return err('شناسه حساب بایگانی‌شده معتبر نیست')
      return ok(await restoreBankAccount(body.id, { req, actor: admin }))
    }
    if (body.replaceIdentity === true) {
      if (!actorHasFullAccess(admin)) return err('اصلاح شناسهٔ حساب به دسترسی کامل نیاز دارد', 403)
      if (req.method !== 'PATCH' || !Number.isSafeInteger(body.id) || body.id <= 0 || body.id > 2147483647 || typeof body.revision !== 'string')
        return err('شناسه یا نسخهٔ حساب بانکی معتبر نیست', 422)
      return ok(await registerCorrectedBankAccount(body.id, body, { req, actor: admin }))
    }
    const account = await saveBankAccount(body, { req, actor: admin })
    await auditAdmin({ req, actor: admin, action: 'bank_account.save', targetType: 'BankAccount', targetId: account.id, metadata: { bankName: account.bankName, active: account.active } })
    return ok({ account })
  } catch (error) {
    if (error instanceof TransferError) return err(error.message, error.status, error.code ? { code: error.code } : undefined)
    if (error instanceof Error && error.message.includes('bank account purpose has open payments')) {
      return err('این حساب پرداخت یا رسید باز دارد. پس از تعیین تکلیف پرداخت‌ها و رسیدها، کاربرد حساب را تغییر دهید.', 409, { code: 'PAY_BANK_ACCOUNT_IN_USE' })
    }
    // The database guard also covers concurrent writes and legacy identifier formatting.
    if (error instanceof Error && error.message.includes('dedicated bank identity cannot be aliased or exposed through another account')) {
      return err('شماره کارت، حساب یا شبا در یک حساب ثبت‌شدهٔ دیگر استفاده شده است. برای رفع تداخل، حساب موجود را بررسی کنید.', 409, { code: 'PAY_BANK_ACCOUNT_IDENTITY_CONFLICT' })
    }
    return err('ذخیرهٔ حساب بانکی انجام نشد. دوباره تلاش کنید.', 500)
  }
}

export async function DELETE_account(req: NextRequest) {
  const admin = await requirePerm(req, 'gateways.manage')
  if (!admin) return err('forbidden', 403)
  const origin = req.headers.get('origin')
  if (!origin || !originIsThisSite(origin, req.headers.get('host'))) return err('مبدأ درخواست معتبر نیست', 403)
  const id = Number(req.nextUrl.searchParams.get('id'))
  if (!Number.isSafeInteger(id) || id <= 0) return err('invalid id')
  const mode = req.nextUrl.searchParams.get('mode')
  if (mode !== null && mode !== 'retire' && mode !== 'archive' && mode !== 'remove' && mode !== 'permanent') return err('روش حذف معتبر نیست', 422)
  if (mode !== null && !actorHasFullAccess(admin)) return err('مدیریت چرخهٔ حساب به دسترسی کامل نیاز دارد', 403)
  try {
    return ok(await retireBankAccount(id, { req, actor: admin }, mode ?? 'legacy'))
  } catch (error) {
    return error instanceof TransferError ? err(error.message, error.status, error.code ? { code: error.code } : undefined)
      : err('حذف حساب بانکی انجام نشد؛ دوباره تلاش کنید', 500)
  }
}

// ------------------------------------------------------------ receipts (invoices.manage)

export async function GET_receipts(req: NextRequest) {
  if (!await requirePerm(req, 'invoices.manage')) return err('forbidden', 403)
  const status = req.nextUrl.searchParams.get('status') || 'PENDING'
  if (!['PENDING', 'APPROVED', 'REJECTED', 'ALL'].includes(status)) return err('invalid status')
  const payAccess = Boolean(await requirePerm(req, 'mobocom-pay.manage'))
  const scope = payAccess ? {} : { invoice: { kind: { not: 'PAY_COLLECTION' } } }
  const [receipts, counts] = await Promise.all([
    db.paymentReceipt.findMany({
      where: { ...scope, ...(status === 'ALL' ? {} : { status }) }, orderBy: { createdAt: status === 'PENDING' ? 'asc' : 'desc' }, take: 100,
      include: {
        invoice: { select: { number: true, total: true, currency: true, status: true, kind: true, product: { select: { name: true } }, plan: { select: { name: true } } } },
        user: { select: { id: true, name: true, email: true, phone: true } },
        bankAccount: { select: { bankName: true, holderName: true, cardNumber: true } },
      },
    }),
    db.paymentReceipt.groupBy({ by: ['status'], where: scope, _count: { _all: true } }),
  ])
  return ok({
    receipts: receipts.map(({ imageDigest: _digest, ...receipt }) => ({ ...receipt, user: receipt.user || { id: 0, name: 'مشتری درگاه پرداخت', email: '', phone: '' }, amountMinor: receipt.amountMinor.toString() })),
    counts: Object.fromEntries(counts.map((row) => [row.status, row._count._all])),
  })
}

export async function REVIEW_receipt(req: NextRequest) {
  const admin = await requirePerm(req, 'invoices.manage')
  if (!admin) return err('forbidden', 403)
  const body = await req.json().catch(() => null)
  const id = Number(body?.id)
  const action = body?.action === 'approve' ? 'approve' : body?.action === 'reject' ? 'reject' : null
  if (!Number.isSafeInteger(id) || id <= 0 || !action) return err('invalid input')
  try {
    const result = await reviewReceipt({ ...admin, req }, id, action, String(body?.note || ''), body?.trackingCode)
    await auditAdmin({ req, actor: admin, action: `receipt.${action}`, targetType: 'PaymentReceipt', targetId: id, metadata: { warning: 'warning' in result ? result.warning : undefined } })
    return ok(result)
  } catch (error) { return fail(error) }
}
