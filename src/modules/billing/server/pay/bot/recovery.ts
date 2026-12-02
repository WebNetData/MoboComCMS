import { PayError } from '@/modules/billing/domain/pay'
import type { PayBotDeliveryView } from '@/modules/billing/domain/pay-bot'
import { enqueue } from '@/modules/operations/server/enqueue'
import { merchantFor, payAudit, payTransaction, type PayActor } from '../context'
import { overdueDelivery } from './operations'
import { canRequestBotStatus } from './delivery-access'
import { botStatusCheckKey, enqueueBotStatusCheck } from './status-recovery'
import { botWalletUrl } from '@/modules/billing/domain/pay-bot-wallet'
import { queueWalletSurplus } from './surplus-delivery'

export async function botDeliveries(actor: PayActor): Promise<PayBotDeliveryView[]> {
  return payTransaction(async tx => {
    const merchant = await merchantFor(actor, tx)
    const rows = await tx.payBotDelivery.findMany({ where: { payment: { merchantId: merchant.id } }, include: { integration: { select: { active: true, version: true, statusRecovery: true } }, payment: { include: { terminal: true } } }, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], take: 100 })
    return rows.map(row => ({ id: row.id, deliveryAction: row.deliveryAction, paymentId: row.paymentId, externalId: row.payment.externalId, terminalName: row.payment.terminal.name, status: row.status as PayBotDeliveryView['status'], paymentStatus: row.payment.status === 'PENDING' && row.payment.expiresAt.getTime() <= Date.now() ? 'EXPIRED' : row.payment.status as PayBotDeliveryView['paymentStatus'], attempts: row.attempts, version: row.version, lastCode: row.lastCode, httpStatus: row.httpStatus, updatedAt: row.updatedAt.toISOString(), statusRecovery: row.statusRecovery, canCheckStatus: canRequestBotStatus(row) }))
  })
}

export async function recoverBotDelivery(actor: PayActor, input: Record<string, unknown>) {
  if (actor.machine) throw new PayError('بررسی نتیجه فقط از حساب پذیرنده انجام می‌شود', 403)
  if (typeof input.id !== 'string' || !Number.isSafeInteger(input.version) || !['retry','confirm','inspect','queue','status'].includes(String(input.action)) || (input.action !== 'status' && input.confirmed !== true)) throw new PayError('تأیید آگاهانه و نسخهٔ فعلی نتیجه لازم است')
  return payTransaction(async tx => {
    const merchant = await merchantFor(actor, tx, true)
    const row = await tx.payBotDelivery.findFirst({ where: { id: input.id as string, payment: { merchantId: merchant.id } }, include: { integration: true, payment: { include: { terminal: true } } } })
    if (!row) throw new PayError('نتیجه پیدا نشد', 404)
    if (row.version !== input.version || row.payment.status !== 'PAID' || !row.payment.walletTxId) throw new PayError('وضعیت تغییر کرده یا قابل بررسی مجدد نیست', 409)
    if (row.deliveryAction === 'WALLET_ONLY' && input.action === 'confirm') throw new PayError('شارژ کیف پول فقط با پاسخ قطعی همان ربات تأیید می‌شود؛ وضعیت را استعلام کنید.', 409)
    if (input.action === 'status') {
      if (!canRequestBotStatus(row)) throw new PayError('استعلام برای این ارسال در دسترس نیست', 409)
      const previous = await tx.backgroundJob.findUnique({ where: { dedupeKey: botStatusCheckKey(row.id, row.version) }, select: { status: true } })
      if (previous?.status === 'QUEUED' || previous?.status === 'RUNNING') return { saved: true }
      if (row.lastCode.startsWith('STATUS_') && row.updatedAt.getTime() > Date.now() - 15_000) throw new PayError('پس از چند ثانیه دوباره وضعیت را استعلام کنید', 429)
      await enqueueBotStatusCheck(tx, row.id, row.version)
      await payAudit(tx, actor, 'bot.status-check-requested', row.id, { paymentId: row.paymentId, status: 'UNKNOWN' })
      return { saved: true }
    }
    if (input.action === 'inspect' || input.action === 'queue') {
      if (!overdueDelivery(row) || row.status !== (input.action === 'inspect' ? 'SENDING' : 'QUEUED')) throw new PayError('این ارسال معطل یا قابل بررسی نیست', 409)
      const inspect = input.action === 'inspect'
      const claim = await tx.payBotDelivery.updateMany({ where: { id: row.id, status: row.status, version: row.version }, data: { status: inspect ? 'UNKNOWN' : 'QUEUED', version: { increment: 1 }, lastCode: inspect ? 'OPERATOR_INSPECTED_INTERRUPTION' : 'EXPLICIT_QUEUE_REPAIR' } })
      if (claim.count !== 1) throw new PayError('وضعیت هم‌زمان تغییر کرده است', 409)
      if (!inspect) await enqueue('pay.bot-delivery', { deliveryId: row.id }, { dedupeKey: 'pay-bot:' + row.id }, tx)
      if (inspect && row.statusRecovery) await enqueueBotStatusCheck(tx, row.id, row.version + 1)
      await payAudit(tx, actor, inspect ? 'bot.inspected' : 'bot.queue-repair', row.id, { paymentId: row.paymentId, before: row.status, status: inspect ? 'UNKNOWN' : 'QUEUED' })
      return { saved: true }
    }
    if (!['UNKNOWN','BLOCKED'].includes(row.status)) throw new PayError('نتیجه قابل بررسی مجدد نیست', 409)
    const retry = input.action === 'retry'
    if (retry && row.statusRecovery && row.status === 'UNKNOWN') throw new PayError('برای این ارسال، وضعیت سفارش را در پنل ربات استعلام کنید', 409)
    if (retry && row.statusRecovery && row.deliveryAction !== 'WALLET_ONLY' && !row.integration.statusRecovery) throw new PayError('قرارداد استعلام و تحویل یکتا برای این اتصال فعال نیست', 409)
    if (retry && row.deliveryAction === 'WALLET_ONLY' && (row.integration.walletProfile === 'NONE' || row.integration.walletReadyVersion !== row.integration.version)) throw new PayError('ابتدا پل سازگار کیف پول را بررسی و فعال کنید.', 409)
    if (retry && row.deliveryAction === 'WALLET_ONLY' && row.attempts > 0 && (botWalletUrl(row.integration.callbackUrl) !== row.callbackUrl || row.integration.callbackTokenCiphertext !== row.callbackTokenCiphertext)) throw new PayError('پس از تلاش شارژ، مقصد یا کلید آن عوض شده است؛ پیش از انتقال مقصد، نتیجهٔ قبلی باید رسیدگی شود.', 409)
    if (retry && (!row.integration.active || !row.payment.terminal.active)) throw new PayError('ابتدا اتصال و پایانه را فعال کنید', 409)
    const claim = await tx.payBotDelivery.updateMany({ where: { id: row.id, version: row.version, status: row.status }, data: {
      status: retry ? 'QUEUED' : 'SENT', version: { increment: 1 }, lastCode: retry ? 'EXPLICIT_RETRY' : 'MERCHANT_CONFIRMED',
      ...(retry ? { configVersion: row.integration.version, callbackUrl: row.deliveryAction === 'WALLET_ONLY' ? botWalletUrl(row.integration.callbackUrl) : row.integration.callbackUrl, callbackTokenCiphertext: row.integration.callbackTokenCiphertext, ackPolicy: row.integration.ackPolicy, attemptToken: '', httpStatus: null } : { confirmedAt: new Date() }),
    } })
    if (!claim.count) throw new PayError('نتیجه هم‌زمان تغییر کرده است', 409)
    if (!retry && row.deliveryAction === 'ORDER') await queueWalletSurplus(tx, row.paymentId)
    if (retry) await enqueue('pay.bot-delivery', { deliveryId: row.id }, { dedupeKey: 'pay-bot-explicit:' + row.id + ':' + (row.version + 1) }, tx)
    await payAudit(tx, actor, retry ? 'bot.explicit-retry' : 'bot.external-confirmation', row.id, { paymentId: row.paymentId, before: row.status, duplicateRiskAccepted: retry })
    return { saved: true }
  })
}
