import type { Prisma } from '@prisma/client'
import { isModuleEnabled } from '@/extensions/server/modules'
import { globalAuthenticationDenied } from '@/modules/identity/server/authentication-restrictions'
import { userOpensSection } from '@/modules/account/server/section-access'
import { loadMaintenance } from '@/modules/site/server/maintenance'

export function botDeliveryRow(tx: Prisma.TransactionClient, id: string) {
  return tx.payBotDelivery.findUnique({
    where: { id },
    include: { integration: true, payment: { include: { merchant: { include: { user: true } }, terminal: true } } },
  })
}

export async function botDeliverySectionAllowed(userId: number) {
  const allowed = await userOpensSection('mobocom-pay', userId, true)
  const maintenance = await loadMaintenance(true)
  return allowed && !maintenance['mobocom-pay']?.enabled
}

export async function canDeliverBot(tx: Prisma.TransactionClient, row: NonNullable<Awaited<ReturnType<typeof botDeliveryRow>>>) {
  const { integration, payment } = row
  const { merchant } = payment
  return payment.status === 'PAID' && !!payment.walletTxId && integration.active && integration.version === row.configVersion
    && (!row.statusRecovery || integration.statusRecovery && integration.callbackUrl === row.callbackUrl && integration.callbackTokenCiphertext === row.callbackTokenCiphertext)
    && integration.terminalId === payment.terminalId && payment.terminal.active && merchant.status === 'ACTIVE' && merchant.user.status === 'ACTIVE'
    && await isModuleEnabled('mobocom-pay', tx) && !await globalAuthenticationDenied(merchant.userId, new Date(), tx)
    && (await tx.setting.findUnique({ where: { key: 'publicApiEnabled' } }))?.value === 'true'
}

export function canRequestBotStatus(row: {
  status: string
  statusRecovery: boolean
  configVersion: number
  integration: { active: boolean; version: number; statusRecovery: boolean }
  payment: { status: string; walletTxId: number | null; terminal: { active: boolean } }
}) {
  return row.status === 'UNKNOWN' && row.statusRecovery && row.integration.statusRecovery && row.integration.active
    && row.integration.version === row.configVersion && row.payment.status === 'PAID' && !!row.payment.walletTxId && row.payment.terminal.active
}
