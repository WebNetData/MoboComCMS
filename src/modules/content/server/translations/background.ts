import { isModuleEnabled } from '@/extensions/server/modules'
import { backgroundGenerationReady, freeGenerationReady } from '@/modules/ai/server/generation'
import { purgeAll } from '@/modules/performance/server/pagecache'
import { EditorError } from '@/modules/editor/server/errors'
import { claimJobLease, lockCurrentJobLease, readJsonSetting, updateJsonSetting, type JobLeaseClaim } from '@/modules/settings/server'
import { db } from '@/platform/database/prisma'
import type { TranslationKind, TranslationLocale } from '../../domain/publication-locales'
import { backgroundPublicationEnabled, backgroundTranslationActor, backgroundTranslationLocales } from './background-authority'
import { TranslationError } from './commands'
import { generateBackgroundTranslation } from './machine'
import { scheduledLegacyDocument } from './legacy-source'
import { generationSourceDigest, journalTranslationsOpen, postFields, sourceFields, translationSourceIsPublic } from './source'
import { enabledItemTypes } from '../registry'
import { catalogDigest, catalogType } from './catalog'
import { catalogDraftCandidate } from './catalog-generation'
import { prepareBackgroundCatalogDraft } from './catalog-background'
import { formsAvailable } from '@/modules/forms/server/availability'
import { formBackgroundSetting, nextFormDraft, prepareBackgroundFormDraft } from '@/modules/forms/server/localization-background'

export const backgroundTranslationIntervalMs = 3 * 60_000
const cursorKey = 'content.translation.background.cursor.v1'
const pageSize = 12
type Lane = { kind: TranslationKind; locale: TranslationLocale }
type ScheduledLane = Lane | { kind: 'catalog' | 'forms' | 'site' | 'menus'; locale: TranslationLocale }

const cursorAfter = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 2147483647 ? value : 0

function updateCursor<T>(lease: JobLeaseClaim, change: (stored: Record<string, unknown>) => T) {
  return updateJsonSetting(cursorKey, async (stored, tx) => {
    if (await lockCurrentJobLease(tx, lease)) return change(stored)
  })
}

async function nextLane(lease: JobLeaseClaim, locales: TranslationLocale[], journalOpen: boolean, catalogLocales: TranslationLocale[], formLocales: TranslationLocale[], publish: boolean) {
  const kinds: TranslationKind[] = journalOpen ? ['pages', 'posts'] : ['pages']
  const lanes: ScheduledLane[] = [
    ...locales.flatMap(locale => kinds.map(kind => ({ kind, locale }))),
    ...(publish ? catalogLocales.flatMap(locale => [{ kind: 'menus' as const, locale }, { kind: 'site' as const, locale }]) : []),
    ...catalogLocales.map(locale => ({ kind: 'catalog' as const, locale })),
    ...formLocales.map(locale => ({ kind: 'forms' as const, locale })),
  ]
  const ids = lanes.map(lane => `${lane.kind}:${lane.locale}`)
  return updateCursor(lease, stored => {
    const previous = typeof stored.last === 'string' ? ids.indexOf(stored.last) : -1
    const index = (previous + 1) % lanes.length
    const key = ids[index]
    const after = cursorAfter(stored[key])
    stored.last = key
    return { ...lanes[index], key, after }
  })
}

async function prepareCatalogLane(lane: { key: string; locale: TranslationLocale }, actorId: number, lease: JobLeaseClaim) {
  const types = (await enabledItemTypes()).filter(catalogType)
  if (!types.length) return 'idle'
  const cursor = await readJsonSetting(cursorKey, db) ?? {}
  const typeKey = lane.key + ':type'
  const previous = types.findIndex(type => type === cursor[typeKey])
  const type = types[(previous + 1) % types.length]
  const key = lane.key + ':' + type
  const { item, nextAfter } = await catalogDraftCandidate(type, lane.locale, cursorAfter(cursor[key]))
  try {
    if (!item) return 'idle'
    const saved = await prepareBackgroundCatalogDraft(
      { type, id: item.id, locale: lane.locale }, actorId, catalogDigest(item), tx => lockCurrentJobLease(tx, lease),
    )
    return saved === 'published' ? 'published' : saved ? 'draft-created' : 'skipped'
  } finally {
    // A worker killed during generation leaves this candidate in the scan.
    // A completed or handled attempt advances normally while its lease is current.
    await updateCursor(lease, stored => {
      stored[typeKey] = type
      stored[key] = item?.id ?? nextAfter
    })
  }
}

function nextCandidates(lane: Lane, after: number) {
  const where = {
    id: { gt: after }, status: 'PUBLISHED', editorFormat: { in: ['blocks-v1', 'legacy'] }, translations: { none: { locale: lane.locale } },
  }
  const orderBy = { id: 'asc' as const }
  return lane.kind === 'pages' ? db.page.findMany({ where, select: sourceFields, orderBy, take: pageSize })
    : db.post.findMany({
      where: { ...where, access: 'PUBLIC', audienceGroups: '', publishedAt: { lte: new Date() } },
      select: postFields, orderBy, take: pageSize,
    })
}

export async function runBackgroundTranslation() {
  const [locales, catalogLocales, formLocales] = await Promise.all([
    backgroundTranslationLocales(), backgroundTranslationLocales(undefined, 'background_catalog_drafts'),
    backgroundTranslationLocales(undefined, formBackgroundSetting),
  ])
  if (!locales.length && !catalogLocales.length && !formLocales.length) return 'disabled'
  const publish = await backgroundPublicationEnabled()
  if (!(await isModuleEnabled('ai-assistant')) || !(await (publish ? backgroundGenerationReady() : freeGenerationReady()))) return 'provider-unavailable'
  const editorReady = locales.length > 0 && await isModuleEnabled('block-editor')
  const formsReady = formLocales.length > 0 && await formsAvailable()
  if (!editorReady && !catalogLocales.length && !formsReady) return 'provider-unavailable'
  const [actor, catalogActor, formActor] = await Promise.all([
    editorReady ? backgroundTranslationActor() : null,
    catalogLocales.length ? backgroundTranslationActor(undefined, 'background_catalog_drafts') : null,
    formsReady ? backgroundTranslationActor(undefined, formBackgroundSetting) : null,
  ])
  if (!actor && !catalogActor && !formActor) return 'authorization-required'
  const lease = await claimJobLease('content.translation.background', backgroundTranslationIntervalMs - 5_000)
  if (!lease) return 'busy'

  const journal = !!actor && await journalTranslationsOpen()
  const count = (actor ? locales.length * (journal ? 2 : 1) : 0) + (catalogActor ? catalogLocales.length * (publish ? 3 : 1) : 0) + (formActor ? formLocales.length : 0)
  // Skip empty queues without waiting another interval. At most one item can spend inference per tick.
  for (let n = 0; n < (publish ? Math.min(count, 8) : 1); n++) {
    const lane = await nextLane(lease, actor ? locales : [], journal, catalogActor ? catalogLocales : [], formActor ? formLocales : [], publish)
    if (!lane) return 'busy'
    const result = await runLane(lane, lease, actor, catalogActor, formActor, publish)
    if (result === 'published') await purgeAll('translation-publication').catch(() => undefined)
    if (result !== 'idle') return result
  }
  return 'idle'
}

type Actor = Awaited<ReturnType<typeof backgroundTranslationActor>>
async function runLane(lane: ScheduledLane & { after: number; key: string }, lease: JobLeaseClaim, actor: Actor, catalogActor: Actor, formActor: Actor, publish: boolean) {
  if (lane.kind === 'site' || lane.kind === 'menus') {
    if (!publish || !catalogActor) return 'authorization-required'
    const prepare = lane.kind === 'site'
      ? (await import('@/modules/site/server/public-copy-translation')).publishNextSiteCopy
      : (await import('@/modules/navigation/server/background-menu-translation')).publishNextMenuTranslation
    return prepare(lane.locale, catalogActor.id, tx => lockCurrentJobLease(tx, lease))
  }
  if (lane.kind === 'forms') {
    if (!formActor) return 'authorization-required'
    const { target, nextAfter } = await nextFormDraft(lane.locale, lane.after)
    try { return target ? await prepareBackgroundFormDraft(target, formActor.id, tx => lockCurrentJobLease(tx, lease)) : 'idle' }
    finally { await updateCursor(lease, stored => { stored[lane.key] = nextAfter }) }
  }
  if (lane.kind === 'catalog') return catalogActor ? prepareCatalogLane(lane, catalogActor.id, lease) : 'authorization-required'
  if (!actor) return 'authorization-required'
  const candidates = await nextCandidates({ kind: lane.kind, locale: lane.locale }, lane.after)
  let nextAfter = candidates.length === pageSize ? candidates[pageSize - 1].id : 0
  let selected, needsReview = false
  for (const candidate of candidates) {
    if (!await translationSourceIsPublic(candidate)) continue
    if (candidate.editorFormat === 'legacy' && !scheduledLegacyDocument(candidate.content)) {
      needsReview = true
      continue
    }
    selected = candidate
    nextAfter = candidate.id
    break
  }
  try {
    if (!selected) return needsReview ? 'skipped' : 'idle'
    const saved = await generateBackgroundTranslation(
      { kind: lane.kind, locale: lane.locale, id: selected.id }, actor, generationSourceDigest(selected), tx => lockCurrentJobLease(tx, lease), publish,
    )
    return saved.publishedAt ? 'published' : 'draft-created'
  } catch (error) {
    if ((error instanceof TranslationError || error instanceof EditorError) && [403, 404, 409, 422].includes(error.status)) return 'skipped'
    throw error
  } finally {
    await updateCursor(lease, stored => { stored[lane.key] = nextAfter })
  }
}
