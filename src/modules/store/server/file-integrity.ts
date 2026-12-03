import { db } from '@/platform/database/prisma'
import { isModuleEnabled } from '@/extensions/server/modules'
import { inspectPrivateFile } from '@/modules/media/server/private-files'
import { enqueue } from '@/modules/operations/server/enqueue'
import { notifyCatalogFileRecalls, pendingCatalogFileRecall } from './file-recall'

const select = { id: true, storageKey: true, sizeBytes: true, sha256: true, integrityDueAt: true } as const
const due = (now: Date) => ({ integrityDueAt: { lte: now } })
const orderBy = [{ integrityDueAt: 'asc' }, { id: 'asc' }] as const
const hour = 3600_000

export async function scheduleStoreFileIntegrity() {
  if (!await isModuleEnabled('store')) return { queued: false }
  const where = due(new Date())
  const [catalog, delivery, recall] = await Promise.all([
    db.productFile.findFirst({ where: { ...where, active: true }, select: { id: true } }),
    db.orderDeliveryFile.findFirst({ where: { ...where, recalledAt: null }, select: { id: true } }),
    db.orderProductFileAccess.findFirst({ where: pendingCatalogFileRecall, select: { orderId: true } }),
  ])
  if (!catalog && !delivery && !recall) return { queued: false }
  await enqueue('store.file-integrity', {}, { dedupeKey: 'store:file-integrity' })
  return { queued: true }
}

export async function checkStoreFileIntegrity(checkpoint: () => Promise<void> = async () => {}) {
  if (!await isModuleEnabled('store')) return { checked: 0, failed: 0 }
  await notifyCatalogFileRecalls(checkpoint)
  const where = due(new Date())
  const query = { select, orderBy: [...orderBy], take: 4 }
  const [catalog, delivery] = await Promise.all([
    db.productFile.findMany({ ...query, where: { ...where, active: true } }),
    db.orderDeliveryFile.findMany({ ...query, where: { ...where, recalledAt: null } }),
  ])
  let checked = 0, failed = 0
  for (const [kind, rows] of [['catalog', catalog], ['delivery', delivery]] as const) {
    for (const row of rows) {
      await checkpoint()
      const { integrityDueAt, ...identity } = row
      const lease = new Date(Date.now() + 120_000)
      const claim = { where: { ...identity, integrityDueAt }, data: { integrityDueAt: lease } }
      const held = kind === 'catalog'
        ? await db.productFile.updateMany({ ...claim, where: { ...claim.where, active: true } })
        : await db.orderDeliveryFile.updateMany({ ...claim, where: { ...claim.where, recalledAt: null } })
      if (!held.count) continue
      const status = await inspectPrivateFile(row, AbortSignal.timeout(45_000))
      await checkpoint()
      const now = new Date()
      const record = {
        where: { ...identity, integrityDueAt: lease },
        data: { integrityStatus: status, integrityCheckedAt: now, integrityDueAt: new Date(now.getTime() + (status === 'OK' ? 24 : 1) * hour) },
      }
      const saved = kind === 'catalog'
        ? await db.productFile.updateMany({ ...record, where: { ...record.where, active: true } })
        : await db.orderDeliveryFile.updateMany({ ...record, where: { ...record.where, recalledAt: null } })
      checked += saved.count
      if (status !== 'OK') failed += saved.count
    }
  }
  return { checked, failed }
}
