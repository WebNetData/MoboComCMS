import { unlink } from 'node:fs/promises'
import { join } from 'node:path'
import type { Prisma } from '@prisma/client'
import { isModuleEnabled } from '@/extensions/server/modules'
import { db } from '@/platform/database/prisma'
import { receiptDirectory } from '@/modules/billing/server/card-transfer'
import { paySettings } from './settings'

export async function prunePayReceiptImages(now = new Date()) {
  if (!await isModuleEnabled('mobocom-pay')) return 0
  const { receiptRetentionDays } = await paySettings.read()
  if (!receiptRetentionDays) return 0

  const cutoff = new Date(now.getTime() - receiptRetentionDays * 86_400_000)
  const eligible: Prisma.PaymentReceiptWhereInput = {
    invoice: { kind: 'PAY_COLLECTION', payCollection: { isNot: null } },
    image: { not: '' },
    AND: [
      { OR: [{ reviewedAt: { lte: cutoff } }, { reviewedAt: null, createdAt: { lte: cutoff } }] },
      { OR: [{ status: 'REJECTED' }, { status: 'APPROVED', invoice: { status: 'PAID' } }] },
    ],
  }
  const candidates = await db.paymentReceipt.findMany({
    where: eligible, select: { id: true, image: true }, orderBy: { id: 'asc' }, take: 250,
  })
  let deleted = 0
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
  return deleted
}
