import { randomUUID } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { isModuleEnabled } from '@/extensions/server/modules'
import { requirePerm, requireUser } from '@/modules/identity/server/access'
import { actorHasFullAccess } from '@/modules/identity/server/staff-guard'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { PayError } from '@/modules/billing/domain/pay'
import { activePayRefundStatuses, payRefundStatuses, type PayRefundStatus, type PayRefundQueueItem } from '@/modules/billing/domain/pay-refund'
import { payAudit, payContext, payTransaction, type PayActor } from './context'

export const refundSummaryFields = { status: true, decisionNote: true } as const
export function eligibleForRefundRequest(payment: { status: string; paidAt: Date | null; walletTxId: number | null; gatewayAttemptRef?: string }) {
  return payment.gatewayAttemptRef !== 'internal-wallet-resolution' && payment.status === 'PAID' && payment.paidAt !== null && payment.walletTxId !== null
}

function requiredNote(value: unknown) {
  const note = typeof value === 'string' ? value.trim() : ''
  if (note.length < 8 || note.length > 400) throw new PayError('توضیح باید بین ۸ و ۴۰۰ نویسه باشد', 422)
  return note
}

export function requestPayRefund(req: NextRequest, input: Record<string, unknown>) {
  const { paymentId } = input
  const reason = requiredNote(input.reason)
  if (typeof paymentId !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(paymentId)) throw new PayError('شناسهٔ پرداخت معتبر نیست', 422)
  return payTransaction(async tx => {
    const user = await requireUser(req, tx)
    if (!user) throw new PayError('ابتدا وارد حساب موبوکام شوید', 401)
    if (!await isModuleEnabled('mobocom-pay', tx)) throw new PayError('موبوکام پی غیرفعال است', 404)
    const payment = await tx.payPayment.findFirst({
      where: { id: paymentId, payerAccountId: user.id },
      select: { status: true, paidAt: true, walletTxId: true, gatewayAttemptRef: true, refundRequest: { select: { ...refundSummaryFields, releaseNote: true } } },
    })
    if (!payment) throw new PayError('پرداخت پیدا نشد', 404)
    if (await tx.payWalletResolution.count({ where: { settlementPaymentId: paymentId } })) throw new PayError('وجه به شارژ کیف پول ربات اختصاص یافته است؛ بازگشت وجه به رسیدگی و برگشت اعتبار در همان ربات نیاز دارد.', 409, 'BOT_WALLET_REVERSAL_REQUIRED')
    if (payment.refundRequest) return { status: payment.refundRequest.status,
      decisionNote: payment.refundRequest.releaseNote || payment.refundRequest.decisionNote }
    if (!eligibleForRefundRequest(payment)) throw new PayError('درخواست برای پرداخت تأییدشده قابل ثبت است', 409)
    const result = await tx.payRefundRequest.create({ data: { id: randomUUID(), paymentId, reason }, select: refundSummaryFields })
    await payAudit(tx, { ...user, req }, 'refund.request', paymentId)
    return result
  })
}

export function payRefundQueue(actor: PayActor, params: URLSearchParams) {
  const status = params.get('status') ?? 'OPEN'
  const page = Number(params.get('page') ?? '1')
  if ((status !== 'ALL' && status !== 'OPEN' && !Object.hasOwn(payRefundStatuses, status)) || !Number.isSafeInteger(page) || page < 1 || page > 10000)
    throw new PayError('فیلتر یا شمارهٔ صفحه معتبر نیست', 422)
  return payTransaction(async tx => {
    await payContext(actor, tx, 'mobocom-pay.manage')
    const staff = await requirePerm(actor.req, 'mobocom-pay.settle', tx)
    const fullAccess = Boolean(staff && actorHasFullAccess(staff))
    const where = status === 'ALL' ? {} : { status: status === 'OPEN' ? { in: activePayRefundStatuses } : status }
    const rows = await tx.payRefundRequest.findMany({
      where, take: 26, skip: (page - 1) * 25, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: { payment: { select: { externalId: true, totalMinor: true, creditCurrency: true, merchant: { select: { name: true, userId: true } } } } },
    })
    const items: PayRefundQueueItem[] = rows.slice(0, 25).map(row => ({
      id: row.id, paymentId: row.paymentId, order: row.payment.externalId, merchant: row.payment.merchant.name,
      amountRial: row.payment.totalMinor.toString(), reason: row.reason, status: row.status as PayRefundStatus,
      decisionNote: row.decisionNote, createdAt: row.createdAt.toISOString(), version: row.version,
      execution: row.amountMinor === null ? null : { amountRial: row.amountMinor.toString(), transferReference: row.transferReference,
        completedAt: row.completedAt?.toISOString() ?? null, releasedAt: row.releasedAt?.toISOString() ?? null },
      releaseNote: row.releaseNote,
      executionBlock: row.payment.creditCurrency !== 'IRR' ? 'ASSET' : !fullAccess && row.payment.merchant.userId === actor.id ? 'SELF' : !fullAccess && row.status === 'FUNDED' && row.reviewerId !== actor.id ? 'OPERATOR' : null,
      requiresHandover: fullAccess && row.status === 'FUNDED' && row.reviewerId !== actor.id,
    }))
    return { items, hasMore: rows.length > 25, canExecute: Boolean(staff) }
  })
}

export function reviewPayRefund(actor: PayActor, input: Record<string, unknown>) {
  const { id, version, action } = input
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id) || typeof version !== 'number' ||
      !Number.isSafeInteger(version) || version < 0 || (action !== 'review' && action !== 'ready' && action !== 'decline'))
    throw new PayError('شناسه یا تصمیم معتبر نیست', 422)
  const decisionNote = action === 'review' ? '' : requiredNote(input.note)
  const status = action === 'review' ? 'REVIEWING' : action === 'ready' ? 'READY' : 'DECLINED'
  return payTransaction(async tx => {
    await payContext(actor, tx, 'mobocom-pay.manage')
    const row = await tx.payRefundRequest.findUnique({
      where: { id }, select: { paymentId: true, payment: { select: { payerAccountId: true } } },
    })
    if (!row) throw new PayError('درخواست پیدا نشد', 404)
    const changed = await tx.payRefundRequest.updateMany({
      where: { id, version, status: action === 'review' ? 'REQUESTED' : 'REVIEWING' },
      data: { status, decisionNote, reviewerId: actor.id, version: { increment: 1 } },
    })
    if (changed.count !== 1) throw new PayError('درخواست تغییر کرده است؛ صف را بازخوانی کنید', 409)
    await payAudit(tx, actor, 'refund.' + action, row.paymentId, { requestId: id, revision: version + 1 })
    if (status !== 'REVIEWING' && row.payment.payerAccountId) {
      await createInboxEvent({
        userId: row.payment.payerAccountId, kind: 'MOBOCOM_PAY', dedupeKey: 'pay-refund-reviewed:' + id,
        titleFa: 'نتیجهٔ بررسی درخواست بازگشت وجه', titleEn: 'Refund request reviewed',
        href: '/dashboard/invoices', channels: [],
      }, tx)
    }
    return { status, decisionNote }
  })
}
