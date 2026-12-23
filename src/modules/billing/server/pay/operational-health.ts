import { db } from '@/platform/database/prisma'
import { isModuleEnabled } from '@/extensions/server/modules'
import { overdueBotDeliveryWhere } from './bot/operations'
import { payTransaction } from './context'
import { paySettings } from './settings'
import { bankCapacityPools } from './transfer-operations/capacity'
import { smsGatewayAccountIds } from './bale/collection-context'
import { smsConnection } from '@/modules/billing/domain/pay-sms-heartbeat'

export const payBankCapacityWindowDays = 7

/** Expose pool counts only. Operations and Telegram do not need financial records. */
export function payBankCapacityHealth(at?: Date) {
  return payTransaction(async tx => {
    if (!await isModuleEnabled('mobocom-pay', tx)) return null
    const { bale, bankAccountIds } = await paySettings.read(tx)
    if (!bale.enabled && !(await smsGatewayAccountIds(tx, bankAccountIds)).size) return null
    const now = at ?? (await tx.$queryRaw<{ now: Date }[]>`SELECT CURRENT_TIMESTAMP AT TIME ZONE 'UTC' AS now`)[0].now
    const since = new Date(+now - payBankCapacityWindowDays * 86_400_000)
    const pools = await bankCapacityPools(tx, bale, { since, now })
    return {
      sampled: pools.length,
      low: pools.filter(pool => pool.state === 'LOW').length,
      exhausted: pools.filter(pool => pool.state === 'EXHAUSTED').length,
    }
  })
}

/** Report missed heartbeats for configured sources on active automatic destinations. */
export function paySmsOperationalHealth(now = new Date()) {
  return payTransaction(async tx => {
    if (!await isModuleEnabled('mobocom-pay', tx)) return null
    const { bankAccountIds } = await paySettings.read(tx)
    const automaticAccounts = await smsGatewayAccountIds(tx, bankAccountIds)
    if (!automaticAccounts.size) return null
    const sources = await tx.paySmsSource.findMany({
      where: {
        active: true, verified: true, heartbeatIntervalSeconds: { not: null },
        bankAccountId: { in: [...automaticAccounts] },
        bankAccount: { active: true, archivedAt: null, removedAt: null, smsAutoVerify: true },
      },
      select: { version: true, heartbeatIntervalSeconds: true, heartbeatConfigVersion: true, heartbeatSourceVersion: true, heartbeatAt: true },
    })
    const states = sources.map(source => smsConnection(source, now, false).state)
    return {
      online: states.filter(state => state === 'ONLINE').length,
      stale: states.filter(state => state === 'STALE').length,
      awaiting: states.filter(state => state === 'AWAITING').length,
    }
  })
}

/** Aggregate-only signal for the existing Operations Monitor. */
export async function payOperationalHealth(now = new Date()) {
  if (!await isModuleEnabled('mobocom-pay')) return null
  const [botAttention, bankAttention] = await Promise.all([
    db.payBotDelivery.count({
      where: {
        payment: { status: 'PAID' },
        OR: [
          { status: { in: ['UNKNOWN', 'BLOCKED'] } },
          overdueBotDeliveryWhere(now),
        ],
      },
    }),
    db.payBaleCollection.count({
      where: {
        invoice: { status: 'UNPAID' },
        OR: [
          { status: 'REVIEW' },
          { status: 'UNDER_REVIEW', expiresAt: { lte: now } },
        ],
      },
    }),
  ])
  return { botAttention, bankAttention }
}
