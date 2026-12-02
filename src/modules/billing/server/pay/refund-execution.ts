import { PayError } from '@/modules/billing/domain/pay'
import { requirePerm } from '@/modules/identity/server/access'
import { actorHasFullAccess } from '@/modules/identity/server/staff-guard'
import { moveWallet } from '@/modules/wallet/server/wallet'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { payAudit, payContext, payTransaction, type PayActor } from './context'

export function executePayRefund(actor: PayActor, input: Record<string, unknown>) {
  const { id, version, action } = input
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id) || !Number.isSafeInteger(version) ||
      (action !== 'fund' && action !== 'complete' && action !== 'release') || input.confirmed !== true)
    throw new PayError('درخواست و تأیید صریح عملیات لازم است', 422)
  const reference = typeof input.reference === 'string' ? input.reference.trim().toUpperCase() : ''
  if (action === 'complete' && !/^[A-Z0-9_-]{6,100}$/.test(reference))
    throw new PayError('شناسهٔ پیگیری معتبر انتقال لازم است', 422)
  const releaseNote = typeof input.note === 'string' ? input.note.trim() : ''
  if (action === 'release' && (input.noTransfer !== true || releaseNote.length < 8 || releaseNote.length > 400))
    throw new PayError('برای آزادسازی، انجام نشدن انتقال و دلیل آن را تأیید کنید', 422)
  return payTransaction(async tx => {
    await payContext(actor, tx, 'mobocom-pay.manage')
    await payContext(actor, tx, 'mobocom-pay.settle')
    const staff = await requirePerm(actor.req, 'mobocom-pay.settle', tx)
    if (!staff || staff.id !== actor.id || actor.machine) throw new PayError('دسترسی تسویه لازم است', 403)
    const fullAccess = actorHasFullAccess(staff)
    const row = await tx.payRefundRequest.findUnique({
      where: { id }, include: { payment: { include: { merchant: { select: { userId: true } } } } },
    })
    if (!row) throw new PayError('درخواست پیدا نشد', 404)
    const payment = row.payment
    if (await tx.payWalletResolution.count({ where: { settlementPaymentId: payment.id } })) throw new PayError('ابتدا باید برگشت اعتبار کیف پول در همان ربات رسیدگی شود؛ مسیر عادی بازگشت خرید برای این وجه فعال نیست.', 409, 'BOT_WALLET_REVERSAL_REQUIRED')
    if (payment.merchant.userId === actor.id && !fullAccess) throw new PayError('رسیدگی مالی این بازگشت وجه به مدیر کل یا مسئول تسویهٔ دیگری نیاز دارد', 403)
    if (action !== 'fund' && row.reviewerId !== actor.id && row.status === 'FUNDED' &&
        (!fullAccess || input.handover !== true))
      throw new PayError('ثبت انتقال با مسئول رزرو است؛ مدیر کل می‌تواند پس از تطبیق انتقال مسئولیت ثبت را به عهده بگیرد', 403)
    if (action !== 'fund' && (row.status === 'COMPLETED' || row.status === 'RELEASED') && row.reviewerId !== actor.id && !fullAccess)
      throw new PayError('دسترسی ثبت این انتقال مجاز نیست', 403)
    if (action === 'complete' && row.status === 'COMPLETED' && row.transferReference === reference) return { status: row.status }
    if (action === 'release' && row.status === 'RELEASED' && row.releaseNote === releaseNote) return { status: row.status }
    if (action === 'fund' && row.status === 'FUNDED') return { status: row.status }
    const expected = action === 'fund' ? 'READY' : 'FUNDED'
    if (row.status !== expected || row.version !== version) throw new PayError('درخواست تغییر کرده است؛ صف را بازخوانی کنید', 409)
    if (payment.status !== 'PAID' || payment.creditCurrency !== 'IRR' || !payment.walletTxId ||
        !payment.paidAt || (action !== 'release' && !payment.payerAccountId) || payment.totalMinor <= 0n)
      throw new PayError('ثبت مالی برای پرداخت ریالیِ تأییدشده با حساب مشتری ممکن است', 409)
    const status = action === 'fund' ? 'FUNDED' : action === 'complete' ? 'COMPLETED' : 'RELEASED'
    let data: { amountMinor: bigint; reserveWalletTxId: number } |
      { transferReference: string; completedAt: Date } | { releaseWalletTxId: number; releasedAt: Date; releaseNote: string }
    if (action === 'fund') {
      const reserved = await moveWallet({
        userId: payment.merchant.userId, amount: (-payment.totalMinor).toString(), currency: 'IRR',
        type: 'PAY_RESERVE', funds: 'WITHDRAWABLE', idempotencyKey: 'pay-refund-reserve:' + id,
        description: 'رزرو بازگشت وجه موبوکام‌پی',
      }, tx)
      if (!reserved.ok || !reserved.txId) throw new PayError('موجودی قابل برداشت پذیرنده برای رزرو کل مبلغ فاکتور کافی نیست', 409)
      data = { amountMinor: payment.totalMinor, reserveWalletTxId: reserved.txId }
    } else if (action === 'complete') {
      data = { transferReference: reference, completedAt: new Date() }
    } else {
      if (!row.amountMinor || !row.reserveWalletTxId) throw new PayError('سند رزرو پیدا نشد', 409)
      const released = await moveWallet({
        userId: payment.merchant.userId, amount: row.amountMinor.toString(), currency: 'IRR',
        type: 'PAY_RELEASE', funds: 'WITHDRAWABLE', idempotencyKey: 'pay-refund-release:' + id,
        description: 'آزادسازی رزرو بازگشت وجه موبوکام‌پی',
      }, tx)
      if (!released.ok || !released.txId) throw new PayError('آزادسازی رزرو انجام نشد', 409)
      data = { releaseWalletTxId: released.txId, releasedAt: new Date(), releaseNote }
    }
    const claimed = await tx.payRefundRequest.updateMany({
      where: { id, status: expected, version: row.version }, data: { ...data, status, version: { increment: 1 },
        ...(action === 'fund' && { reviewerId: actor.id }) },
    })
    if (claimed.count !== 1) throw new PayError('درخواست هم‌زمان تغییر کرده است', 409)
    await payAudit(tx, actor, 'refund.' + action, payment.id, { requestId: id, amountRial: payment.totalMinor.toString(),
      ownMerchant: payment.merchant.userId === actor.id, handoverFrom: action !== 'fund' && row.reviewerId !== actor.id ? row.reviewerId : null })
    if (action !== 'fund' && payment.payerAccountId) await createInboxEvent({
      userId: payment.payerAccountId, kind: 'MOBOCOM_PAY', dedupeKey: `pay-refund-${status.toLowerCase()}:${id}`,
      titleFa: action === 'complete' ? 'انتقال بازگشت وجه ثبت شد' : 'درخواست بازگشت وجه بدون انتقال بسته شد',
      titleEn: action === 'complete' ? 'Refund transfer recorded' : 'Refund closed without transfer', href: '/dashboard/invoices', channels: [],
    }, tx)
    return { status }
  })
}
