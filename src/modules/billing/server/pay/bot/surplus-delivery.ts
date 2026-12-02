import type { Prisma } from '@prisma/client'
import { enqueue } from '@/modules/operations/server/enqueue'

/** Ordinary service outcome and surplus credit are independent durable deliveries. */
export async function queueWalletSurplus(tx: Prisma.TransactionClient, originalPaymentId: string) {
  const resolution = await tx.payWalletResolution.findUnique({ where: { originalPaymentId }, include: { delivery: true } })
  if (!resolution || resolution.resolutionMode !== 'SERVICE_SURPLUS' || resolution.delivery.status !== 'WAITING') return
  if (!await tx.payBotDelivery.count({ where: { paymentId: originalPaymentId, status: 'SENT', deliveryAction: 'ORDER' } })) return
  const row = resolution.delivery
  const claim = await tx.payBotDelivery.updateMany({ where: { id: row.id, status: 'WAITING', version: row.version }, data: { status: 'QUEUED', version: { increment: 1 } } })
  if (claim.count === 1) await enqueue('pay.bot-delivery', { deliveryId: row.id }, { dedupeKey: 'pay-wallet-surplus:' + row.id }, tx)
}
