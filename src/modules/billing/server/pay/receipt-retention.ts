import { unlink } from 'node:fs/promises'
import { join } from 'node:path'
import type { Prisma } from '@prisma/client'
import { isModuleEnabled } from '@/extensions/server/modules'
import { db } from '@/platform/database/prisma'
import { receiptDirectory } from '@/modules/billing/server/card-transfer'
import { paySettings } from './settings'
import { PayError, type PayReceiptRetentionStatus } from '@/modules/billing/domain/pay'
import { payContext, payTransaction, type PayActor } from './context'
import { requirePerm } from '@/modules/identity/server/access'
import { actorHasFullAccess } from '@/modules/identity/server/staff-guard'
import { runtimeOwnsBackgroundWork } from '@/modules/operations/server/runtime'

const statusKey = 'billing.mobocom-pay.receipt-retention.last-run'

function eligibleImages(days: number, now: Date): Prisma.PaymentReceiptWhereInput {
  const cutoff = new Date(now.getTime() - days * 86_400_000)
  return {
    invoice: { kind: 'PAY_COLLECTION', payCollection: { isNot: null } },
    image: { not: '' },
    AND: [
      { OR: [{ reviewedAt: { lte: cutoff } }, { reviewedAt: null, createdAt: { lte: cutoff } }] },
      { OR: [{ status: 'REJECTED' }, { status: 'APPROVED', invoice: { status: 'PAID' } }] },
    ],
  }
}

export function payReceiptRetentionStatus(actor: PayActor): Promise<PayReceiptRetentionStatus> {
  return payTransaction(async tx => {
    const { settings } = await payContext(actor, tx, 'mobocom-pay.manage')
    const admin = await requirePerm(actor.req, 'mobocom-pay.manage', tx)
    if (!admin || admin.id !== actor.id || actor.machine || !actorHasFullAccess(admin))
      throw new PayError('گزارش پاکسازی رسیدها به دسترسی مدیر کل نیاز دارد', 403)
    const days = settings.receiptRetentionDays
    const [eligible, row] = await Promise.all([
      days ? tx.paymentReceipt.count({ where: eligibleImages(days, new Date()) }) : 0,
      tx.setting.findUnique({ where: { key: statusKey }, select: { value: true } }),
    ])
    let lastRun: PayReceiptRetentionStatus['lastRun'] = null
    try { if (row) lastRun = JSON.parse(row.value) } catch { /* Older diagnostics may be unavailable. */ }
    return { days, eligible, schedulerEnabled: process.env.BACKGROUND_JOBS !== 'false' && runtimeOwnsBackgroundWork(), lastRun }
  })
}

export async function prunePayReceiptImages(now = new Date(), trigger: 'SCHEDULER' | 'EXTERNAL' = 'SCHEDULER') {
  if (!await isModuleEnabled('mobocom-pay')) return 0
  const { receiptRetentionDays } = await paySettings.read()
  if (!receiptRetentionDays) return 0

  const eligible = eligibleImages(receiptRetentionDays, now)
  let deleted = 0
  const recordRun = async (status: 'OK' | 'FAILED') => {
    const value = JSON.stringify({ at: now.toISOString(), status, deleted, trigger })
    await db.setting.upsert({ where: { key: statusKey }, create: { key: statusKey, value }, update: { value } })
  }
  try {
    const candidates = await db.paymentReceipt.findMany({
      where: eligible, select: { id: true, image: true }, orderBy: { id: 'asc' }, take: 250,
    })
    let failures = 0
    for (const candidate of candidates) {
      if (!/^[0-9a-f-]{36}\.(png|jpg|webp)$/.test(candidate.image)) continue
      if (await db.paymentReceipt.count({ where: { image: candidate.image, id: { not: candidate.id } } })) continue
      try {
        await unlink(join(receiptDirectory(), candidate.image))
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') { failures++; continue }
      }
      // Missing files are recoverable after an interrupted run. The receipt row,
      // tracking code, review decision and financial references remain intact.
      const cleared = await db.paymentReceipt.updateMany({
        where: { AND: [eligible, { id: candidate.id, image: candidate.image }] },
        data: { image: '', imageType: '' },
      })
      deleted += cleared.count
    }
    if (failures) throw new Error('Pay receipt image cleanup could not remove ' + failures + ' file(s)')
  } catch (error) {
    await recordRun('FAILED')
    throw error
  }
  await recordRun('OK')
  return deleted
}
