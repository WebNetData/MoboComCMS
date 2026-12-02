import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { botStatusDelivered } from '@/modules/billing/domain/pay-bot'
import { enqueue } from '@/modules/operations/server/enqueue'
import { decryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { payAudit, payTransaction } from '../context'
import { botDeliveryRow, botDeliverySectionAllowed, canDeliverBot, canRequestBotStatus } from './delivery-access'
import { queryBotDeliveryStatus } from '@/modules/billing/server/pay/bot/transport'
import { botWalletAcknowledged, botWalletNotFound, parseBotWalletCredit } from '@/modules/billing/domain/pay-bot-wallet'
import { sendBotWalletCredit } from './wallet-transport'
import { queueWalletSurplus } from './surplus-delivery'

type StatusResult = 'STATUS_DELIVERY_CONFIRMED' | 'STATUS_UNCONFIRMED' | 'STATUS_RESPONSE_UNKNOWN' | 'STATUS_AUTHORITY_CHANGED' | 'STATUS_WALLET_NOT_FOUND'
export const botStatusCheckKey = (id: string, version: number) => `pay-bot-status:${id}:${version}`

export function enqueueBotStatusCheck(tx: Prisma.TransactionClient, deliveryId: string, statusVersion: number) {
  return enqueue(
    'pay.bot-delivery',
    { deliveryId, statusVersion },
    { dedupeKey: botStatusCheckKey(deliveryId, statusVersion), runAt: new Date(Date.now() + 15_000) },
    tx,
  )
}

/** Recovered jobs can repeat the read-only status call. Only one result can claim a delivery version. */
export async function reconcileBotStatus(id: string, version: number) {
  const existing = await botDeliveryRow(db, id)
  if (!existing || existing.status !== 'UNKNOWN' || existing.version !== version || !existing.statusRecovery) return { status: existing?.status ?? 'MISSING' }
  const sectionAllowed = await botDeliverySectionAllowed(existing.payment.merchant.userId)
  const row = await payTransaction(async tx => {
    const current = await botDeliveryRow(tx, id)
    if (!current || current.version !== version || !sectionAllowed || !canRequestBotStatus(current) || !await canDeliverBot(tx, current)) return null
    return current
  })
  let code: StatusResult = 'STATUS_AUTHORITY_CHANGED'
  let httpStatus: number | null = null
  if (row) {
    try {
      const response = row.deliveryAction === 'WALLET_ONLY'
        ? await sendBotWalletCredit(row.callbackUrl, decryptPanelCredential(row.callbackTokenCiphertext), row.walletPayload, true)
        : await queryBotDeliveryStatus(row.callbackUrl, decryptPanelCredential(row.callbackTokenCiphertext), row.payment.externalId, row.id)
      httpStatus = response.status
      const confirmed = row.deliveryAction === 'WALLET_ONLY'
        ? botWalletAcknowledged(response.status, response.body, parseBotWalletCredit(row.walletPayload))
        : botStatusDelivered(response.status, response.body, row.payment.externalId, row.id)
      code = confirmed ? 'STATUS_DELIVERY_CONFIRMED' : row.deliveryAction === 'WALLET_ONLY' && botWalletNotFound(response.status, response.body, parseBotWalletCredit(row.walletPayload)) ? 'STATUS_WALLET_NOT_FOUND' : 'STATUS_UNCONFIRMED'
    } catch {
      code = 'STATUS_RESPONSE_UNKNOWN'
    }
  }
  const sectionStillAllowed = row && await botDeliverySectionAllowed(row.payment.merchant.userId)
  return payTransaction(async tx => {
    const current = await botDeliveryRow(tx, id)
    if (!current || current.version !== version || current.status !== 'UNKNOWN' || !current.statusRecovery) return { status: current?.status ?? 'MISSING' }
    const authorityValid = sectionStillAllowed && canRequestBotStatus(current) && await canDeliverBot(tx, current)
    const result = authorityValid ? code : 'STATUS_AUTHORITY_CHANGED'
    const retryWallet = result === 'STATUS_WALLET_NOT_FOUND'
    const status = result === 'STATUS_DELIVERY_CONFIRMED' ? 'SENT' : retryWallet ? current.attempts < 5 ? 'QUEUED' : 'BLOCKED' : 'UNKNOWN'
    const claim = await tx.payBotDelivery.updateMany({
      where: { id, status: 'UNKNOWN', version },
      data: { status, lastCode: result, version: { increment: 1 }, ...(status === 'SENT' ? { confirmedAt: new Date() } : {}) },
    })
    if (claim.count !== 1) return { status: 'CLAIM_CHANGED' }
    if (status === 'SENT' && current.deliveryAction === 'ORDER') await queueWalletSurplus(tx, current.paymentId)
    if (status === 'QUEUED') await enqueue('pay.bot-delivery', { deliveryId: id }, { dedupeKey: 'pay-wallet-status-retry:' + id + ':' + version, runAt: new Date(Date.now() + 15_000) }, tx)
    const actor = current.payment.merchant.user
    await payAudit(tx, actor, 'bot.status-check-result', id, { paymentId: current.paymentId, status, code: result, httpStatus })
    return { status }
  })
}
