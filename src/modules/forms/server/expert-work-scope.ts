import { db } from '@/platform/database/prisma'
import { normalizeSettings } from '@/modules/forms/domain/forms'
import { mayHandle } from './advanced'

/** Reuse the Forms handler policy without pulling the builder or submission answers into the queue. */
export async function expertWorkForms(actorId: number, manager: boolean) {
  const rows = await db.siteForm.findMany({ select: { id: true, settings: true } })
  return rows.flatMap(row => {
    try {
      const settings = normalizeSettings(JSON.parse(row.settings || '{}'))
      return mayHandle({ settings }, { id: actorId }, manager) ? [{ id: row.id, handlers: settings.handlers }] : []
    } catch {
      return []
    }
  })
}
