import { freeGenerationReady } from '@/modules/ai/server/generation'
import { authorizedManualJob, manualContinuation, manualJobKey } from '@/modules/operations/server/queue-authority'
import { enqueue } from '@/modules/operations/server/enqueue'
import { invalidateSettingsCache, updateJsonSetting } from '@/modules/settings/server'
import { db } from '@/platform/database/prisma'
import { MENU_TRANSLATION_JOB, menuTranslationTarget } from '../domain/menu-translation'
import { menuTranslationEnabled, savedMenuTranslationSource } from './menu-translation'
import { AUTOMATIC_MENU_PREFIX, menuTranslationKey, parseMenuPolicy } from './menu-translation-policy'

const cursorKey = 'navigation.menu-translation.cursor.v1'
const policyKeys = { startsWith: AUTOMATIC_MENU_PREFIX }

function finishedDraft(job: { status: string; result: string } | null): { state?: string; basis?: string } | null {
  if (job?.status !== 'DONE') return null
  try { return JSON.parse(job.result) }
  catch { return null }
}

export async function runAutomaticMenuTranslation() {
  const first = await db.setting.findFirst({ where: { key: policyKeys }, orderBy: { key: 'asc' } })
  if (!first) return 'disabled'
  const row = await updateJsonSetting(cursorKey, async (cursor, tx) => {
    const after = typeof cursor.last === 'string' ? cursor.last : ''
    const next = await tx.setting.findFirst({ where: { key: { ...policyKeys, gt: after } }, orderBy: { key: 'asc' } }) ?? first
    cursor.last = next.key
    return next
  })
  const suffix = row.key.slice(AUTOMATIC_MENU_PREFIX.length)
  const separator = suffix.lastIndexOf(':')
  const target = menuTranslationTarget(suffix.slice(0, separator), suffix.slice(separator + 1))
  const policy = parseMenuPolicy(row.value)
  if (!target || !policy || !await authorizedManualJob(policy.authority)) return 'authorization-required'
  if (!await menuTranslationEnabled(target)) return 'disabled'
  const { basis, candidates } = await savedMenuTranslationSource(target)
  if (!candidates.length) return 'idle'
  const dedupeKey = manualJobKey(MENU_TRANSLATION_JOB, policy.actorId, menuTranslationKey(target))
  if (policy.lastBasis === basis) {
    const latest = await db.backgroundJob.findUnique({ where: { dedupeKey }, select: { status: true, result: true } })
    if (finishedDraft(latest)?.state !== 'changed') return 'idle'
  }
  if (!await freeGenerationReady()) return 'provider-unavailable'

  const outcome = await db.$transaction(async tx => {
    if (!await authorizedManualJob(policy.authority, tx)) return 'authorization-required'
    const previous = await tx.backgroundJob.findUnique({ where: { dedupeKey }, select: { status: true, result: true } })
    // A pending job may target the preceding publication. Leave this snapshot eligible for the next slot.
    if (previous?.status === 'QUEUED' || previous?.status === 'RUNNING') return 'busy'
    const claim = await tx.setting.updateMany({
      where: { key: row.key, value: row.value },
      data: { value: JSON.stringify({ epoch: policy.epoch, authority: policy.authority, lastBasis: basis }) },
    })
    if (claim.count !== 1) return 'changed'
    const result = finishedDraft(previous)
    if (result?.state === 'ready' && result.basis === basis) return 'already-prepared'
    const payload = manualContinuation(policy.authority, { ...target, basis, autoEpoch: policy.epoch })
    await enqueue(MENU_TRANSLATION_JOB, payload, { dedupeKey }, tx)
    return 'queued'
  }, { isolationLevel: 'Serializable' })
  if (outcome === 'queued' || outcome === 'already-prepared') await invalidateSettingsCache()
  return outcome
}
