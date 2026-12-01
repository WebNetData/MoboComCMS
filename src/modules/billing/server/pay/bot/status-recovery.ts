import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { botStatusDelivered } from '@/modules/billing/domain/pay-bot'
import { enqueue } from '@/modules/operations/server/enqueue'
import { decryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { payAudit, payTransaction } from '../context'
import { botDeliveryRow, botDeliverySectionAllowed, canDeliverBot, canRequestBotStatus } from './delivery-access'
import { queryBotDeliveryStatus } from '@/modules/billing/server/pay/bot/transport'

type StatusResult = 'STATUS_DELIVERY_CONFIRMED' | 'STATUS_UNCONFIRMED' | 'STATUS_RESPONSE_UNKNOWN' | 'STATUS_AUTHORITY_CHANGED'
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
      const response = await queryBotDeliveryStatus(row.callbackUrl, decryptPanelCredential(row.callbackTokenCiphertext), row.payment.externalId, row.id)
      httpStatus = response.status
      code = botStatusDelivered(response.status, response.body, row.payment.externalId, row.id) ? 'STATUS_DELIVERY_CONFIRMED' : 'STATUS_UNCONFIRMED'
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
    const status = result === 'STATUS_DELIVERY_CONFIRMED' ? 'SENT' : 'UNKNOWN'
    const claim = await tx.payBotDelivery.updateMany({
      where: { id, status: 'UNKNOWN', version },
      data: { status, lastCode: result, version: { increment: 1 }, ...(status === 'SENT' ? { confirmedAt: new Date() } : {}) },
    })
    if (claim.count !== 1) return { status: 'CLAIM_CHANGED' }
    const actor = current.payment.merchant.user
    await payAudit(tx, actor, 'bot.status-check-result', id, { paymentId: current.paymentId, status, code: result, httpStatus })
    return { status }
  })
}
