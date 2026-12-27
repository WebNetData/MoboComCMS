import { db } from '@/platform/database/prisma'
import type { RestoreCommit } from '@/modules/content/server/revisions'
import { ArtistProfileError } from '@/modules/music/domain/artist-profile'
import { projectedTermFields } from '@/modules/taxonomy/server/taxonomy'
import { syncCredits } from '@/modules/cinema/server/people'
import { mediaRevisionState, restoreMediaRelations } from '@/modules/media/server/revision-state'
import type { Resource, Input } from './admin-resource'

export function restoreMediaTransaction(
  resource: Resource, type: string, id: number, values: (current: Input) => Input, commit?: RestoreCommit,
) {
  return db.$transaction(async (tx) => {
    const before = await mediaRevisionState(type, await resource.delegate(tx).findUnique({ where: { id } }), tx)
    if (!before) throw Object.assign(new Error('not found'), { status: 404 })
    if (type === 'music-artists' && before.mergedIntoId) throw new ArtistProfileError('پروفایل ادغام شده است؛ تاریخچهٔ پروفایل اصلی را باز کنید', 409)
    const data = values(before), relations = data.__relations
    delete data.__relations
    if (resource.taxonomy && typeof relations === 'string') {
      const terms = JSON.parse(relations).terms
      if (terms) Object.assign(data, await projectedTermFields(tx, resource.taxonomy, id, terms))
    }
    const claimed = await resource.delegate(tx).updateMany({ where: { id, updatedAt: before.updatedAt }, data: { updatedAt: new Date() } })
    if (!claimed.count) throw Object.assign(new Error('این مورد هم‌زمان تغییر کرده است'), { status: 409 })
    const saved = await resource.delegate(tx).update({ where: { id }, data })
    await restoreMediaRelations(tx, type, id, relations)
    if (type === 'cinema-titles') await syncCredits(tx, id)
    const after = (await mediaRevisionState(type, saved, tx))!
    await commit?.(tx, before, after)
    return { before, after }
  }, { isolationLevel: 'Serializable', timeout: 30_000 })
}
