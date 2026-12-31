import { db } from '@/platform/database/prisma'
import { cached, invalidate } from '@/platform/cache/kv'
import type { Prisma } from '@prisma/client'
export { generalSettingsState, generalSettingsRevision, saveGeneralSettings, restoreGeneralSettings } from '@/modules/settings/server/general'
export { createSectionSettingsHistory, sectionSettingsRevision, type SectionSettingsContext, type SectionAuditEnvelope } from '@/modules/settings/server/section-history'
export { JsonSettingMutationError, updateJsonSetting } from '@/modules/settings/server/json-mutation'

// Settings are read on nearly every request; they are cached briefly and
// dropped on every write (lease rows change constantly and are never cached).
const TTL_MS = 30_000

export async function getSettings(): Promise<Record<string, string>> {
  const all = await cached('settings:all', TTL_MS, async () => {
    // Private staff discussion is read only by its permission-checked Studio endpoint.
    const rows = await db.setting.findMany({ where: { NOT: [
      { key: { startsWith: 'lease.' } },
      { key: { startsWith: 'studio.review.v1.' } },
    ] } })
    return Object.fromEntries(rows.map((row) => [row.key, row.value]))
  })
  return { ...all }
}

export const invalidateSettingsCache = () => invalidate('settings:').catch(() => undefined)

export async function setSetting(key: string, value: string, transaction?: Pick<Prisma.TransactionClient, 'setting'>) {
  await (transaction ?? db).setting.upsert({ where: { key }, update: { value }, create: { key, value } })
  if (!transaction) await invalidateSettingsCache()
}

/** A JSON setting; a missing or corrupt value yields `undefined` so callers apply their defaults. */
export async function readJsonSetting(key: string, reader?: Pick<Prisma.TransactionClient, 'setting'>): Promise<Record<string, unknown> | undefined> {
  const raw = reader || key.startsWith('lease.')
    ? (await (reader ?? db).setting.findUnique({ where: { key } }))?.value ?? null
    : await cached(`settings:key:${key}`, TTL_MS, async () => (await db.setting.findUnique({ where: { key } }).catch(() => null))?.value ?? null)
  if (raw === null) return undefined
  try {
    const value = JSON.parse(raw)
    return value && typeof value === 'object' && !Array.isArray(value) ? value : undefined
  } catch { return undefined }
}

export async function writeJsonSetting(key: string, value: unknown) {
  await setSetting(key, JSON.stringify(value))
}

export type JobLeaseClaim = { key: string; expiresAt: string }

/** Cluster-wide lease. A UTC ISO expiry sorts as text on SQLite and PostgreSQL. */
export async function claimJobLease(name: string, ttlMs: number): Promise<JobLeaseClaim | null> {
  if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new RangeError('Lease duration must be positive and finite')
  const key = `lease.${name}`
  const now = new Date()
  const until = new Date(now.getTime() + ttlMs).toISOString()
  // Conflict is normal contention, not a failed insert. The conditional upsert
  // grants either the first slot or an expired one in a single database statement.
  // Real database failures propagate to the scheduler's jobs.failed handler.
  const rows = await db.$queryRaw<Array<{ key: string }>>`
    INSERT INTO "Setting" ("key", "value") VALUES (${key}, ${until})
    ON CONFLICT ("key") DO UPDATE SET "value" = excluded."value"
    WHERE "Setting"."value" < ${now.toISOString()}
    RETURNING "key"
  `
  return rows.length === 1 ? { key, expiresAt: until } : null
}

export async function acquireLease(name: string, ttlMs: number): Promise<boolean> {
  return (await claimJobLease(name, ttlMs)) !== null
}

/** Lock the winning lease row until the caller's progress transaction commits. */
export async function lockCurrentJobLease(tx: Prisma.TransactionClient, claim: JobLeaseClaim): Promise<boolean> {
  const { count } = await tx.setting.updateMany({
    where: { key: claim.key, value: { equals: claim.expiresAt, gt: new Date().toISOString() } },
    data: { value: claim.expiresAt },
  })
  return count === 1
}
