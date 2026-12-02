import { randomUUID } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { decryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { enqueue } from '@/modules/operations/server/enqueue'
import { botAcknowledged } from '@/modules/billing/domain/pay-bot'
import { payAudit, payTransaction } from '../context'
import { sendBotVerification } from '@/modules/billing/server/pay/bot/transport'
import { PayCallbackNotSentError,botRetryDelay } from '@/modules/billing/domain/pay-outbound'
import { botDeliveryRow, botDeliverySectionAllowed, canDeliverBot } from './delivery-access'
import { enqueueBotStatusCheck, reconcileBotStatus } from './status-recovery'
import { botWalletAcknowledged, parseBotWalletCredit } from '@/modules/billing/domain/pay-bot-wallet'
import { sendBotWalletCredit } from './wallet-transport'
import { queueWalletSurplus } from './surplus-delivery'

/** Called only after the payment's status and Wallet link were claimed in the same transaction. */
export async function queueBotDelivery(tx: Prisma.TransactionClient, paymentId: string) {
  const row = await tx.payBotDelivery.findUnique({ where: { paymentId } })
  if (!row || row.status !== 'WAITING') return
  if (row.deliveryAction === 'WALLET_ONLY' && parseBotWalletCredit(row.walletPayload).disposition === 'SURPLUS') return
  const claimed = await tx.payBotDelivery.updateMany({ where: { id: row.id, status: 'WAITING', version: row.version }, data: { status: 'QUEUED', version: { increment: 1 } } })
  if (claimed.count !== 1) throw new Error('Bot delivery intent changed')
  await enqueue('pay.bot-delivery', { deliveryId: row.id }, { dedupeKey: 'pay-bot:' + row.id }, tx)
}

/** Queue replay never repeats an uncertain outbound action. */
export async function deliverBotPayment(payload: Record<string, unknown>) {
  const id = String(payload.deliveryId || '')
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('Invalid bot delivery intent')
  if (Object.hasOwn(payload, 'statusVersion')) {
    const version = payload.statusVersion
    if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1) throw new Error('Invalid bot status check intent')
    return reconcileBotStatus(id, version)
  }
  const existing = await botDeliveryRow(db, id)
  if (!existing || ['WAITING','SENT','UNKNOWN','BLOCKED'].includes(existing.status)) return { status: existing?.status || 'MISSING' }
  if(existing.status==='QUEUED'&&existing.lastCode==='NOT_SENT_RETRY'&&existing.lastAttemptAt&&existing.lastAttemptAt.getTime()+botRetryDelay(existing.attempts)>Date.now())return {status:'QUEUED'}
  if (existing.status === 'SENDING') {
    if (!existing.lastAttemptAt || existing.lastAttemptAt.getTime() > Date.now() - 120_000) return { status: 'SENDING' }
    await payTransaction(async tx => {
      const claim = await tx.payBotDelivery.updateMany({ where: { id, status: 'SENDING', version: existing.version }, data: { status: 'UNKNOWN', lastCode: 'INTERRUPTED_AFTER_CLAIM', version: { increment: 1 } } })
      if (claim.count) {
        if (existing.statusRecovery) await enqueueBotStatusCheck(tx, id, existing.version + 1)
        await payAudit(tx, { id: existing.payment.merchant.userId, email: existing.payment.merchant.user.email }, 'bot.interrupted', id, { paymentId: existing.paymentId, status: 'UNKNOWN' })
      }
    })
    return { status: 'UNKNOWN' }
  }
  const sectionAllowed = await botDeliverySectionAllowed(existing.payment.merchant.userId)
  const attempt = await payTransaction(async tx => {
    const row = await botDeliveryRow(tx, id)
    if (!row || row.status !== 'QUEUED') return null
    if (!sectionAllowed || !await canDeliverBot(tx, row)) {
      const changed = await tx.payBotDelivery.updateMany({ where: { id, status: 'QUEUED', version: row.version }, data: { status: 'BLOCKED', lastCode: 'CONFIG_OR_AUTHORITY_CHANGED', version: { increment: 1 } } })
      if (!changed.count) throw new Error('Bot delivery claim changed')
      await payAudit(tx, { id: row.payment.merchant.userId, email: row.payment.merchant.user.email }, 'bot.blocked', id, { paymentId: row.paymentId, code: 'CONFIG_OR_AUTHORITY_CHANGED' })
      return null
    }
    const token = randomUUID()
    const claim = await tx.payBotDelivery.updateMany({ where: { id, status: 'QUEUED', version: row.version }, data: { status: 'SENDING', attemptToken: token, lastAttemptAt: new Date(), attempts: { increment: 1 }, version: { increment: 1 } } })
    if (!claim.count) return null
    // Durable reconciliation also covers a process dying after the external system applied the action.
    await enqueue('pay.bot-delivery', { deliveryId: id }, { dedupeKey: 'pay-bot-reconcile:' + id + ':' + token, runAt: new Date(Date.now() + 125_000) }, tx)
    await payAudit(tx, { id: row.payment.merchant.userId, email: row.payment.merchant.user.email }, 'bot.sending', id, { paymentId: row.paymentId, attempt: row.attempts + 1 })
    return { row, token }
  })
  if (!attempt) return { status: 'BLOCKED_OR_CLAIMED' }
  let status = 'UNKNOWN', code = 'RESPONSE_UNKNOWN', httpStatus: number | null = null
  try {
    const response = attempt.row.deliveryAction === 'WALLET_ONLY'
      ? await sendBotWalletCredit(attempt.row.callbackUrl, decryptPanelCredential(attempt.row.callbackTokenCiphertext), attempt.row.walletPayload)
      : await sendBotVerification(
      attempt.row.callbackUrl,
      decryptPanelCredential(attempt.row.callbackTokenCiphertext),
      attempt.row.payment.externalId,
      attempt.row.statusRecovery ? attempt.row.id : undefined,
    )
    httpStatus = response.status
    const acknowledged = attempt.row.deliveryAction === 'WALLET_ONLY'
      ? botWalletAcknowledged(response.status, response.body, parseBotWalletCredit(attempt.row.walletPayload))
      : botAcknowledged(attempt.row.ackPolicy, response.status, response.body)
    if (acknowledged) { status = 'SENT'; code = 'ACKNOWLEDGED' }
    else code = 'ACK_NOT_MATCHED'
  } catch(error) {
    // A failed DNS/config/CONNECT/TLS preflight sent no payment command. Unknown
    // POST outcomes remain UNKNOWN and are never automatically repeated.
    if(error instanceof PayCallbackNotSentError){status=attempt.row.attempts+1<5?'QUEUED':'BLOCKED';code=status==='QUEUED'?'NOT_SENT_RETRY':'NOT_SENT_RETRY_EXHAUSTED'}
  }
  await payTransaction(async tx => {
    const claim = await tx.payBotDelivery.updateMany({ where: { id, status: 'SENDING', attemptToken: attempt.token }, data: { status, lastCode: code, httpStatus, confirmedAt: status === 'SENT' ? new Date() : null, version: { increment: 1 } } })
    if (!claim.count) return
    if (status === 'SENT' && attempt.row.deliveryAction === 'ORDER') await queueWalletSurplus(tx, attempt.row.paymentId)
    if (status === 'UNKNOWN' && attempt.row.statusRecovery) await enqueueBotStatusCheck(tx, id, attempt.row.version + 2)
    if(status==='QUEUED')await enqueue('pay.bot-delivery',{deliveryId:id},{dedupeKey:'pay-bot-not-sent:'+id+':'+attempt.token,runAt:new Date(Date.now()+botRetryDelay(attempt.row.attempts+1))},tx)
    await payAudit(tx, { id: attempt.row.payment.merchant.userId, email: attempt.row.payment.merchant.user.email }, 'bot.result', id, { paymentId: attempt.row.paymentId, status, code, httpStatus })
  })
  return { status }
}
