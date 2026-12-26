import { isModuleEnabled } from '@/extensions/server/modules'
import type { Prisma } from '@prisma/client'
import { generateBackgroundCopy } from '@/modules/ai/server/generation'
import { auditSystemStrict } from '@/platform/audit/server'
import { db } from '@/platform/database/prisma'
import type { ItemType } from '../../domain/items'
import type { TranslationLocale } from '../../domain/publication-locales'
import { itemCards } from '../registry'
import { backgroundPublicationEnabled, backgroundTranslationActor, backgroundTranslationLocales } from './background-authority'
import { catalogDigest } from './catalog'
import { catalogTranslationBaseline } from './catalog-baseline'
import { generateCatalogCopy } from './catalog-generation'
import { catalogLiveCopy, recordCatalogPublication } from './catalog-publication'
import { withCatalogDraftClaim, type OwnsTranslationClaim } from './generation-claims'
import { TranslationError } from './commands'

const setting = 'background_catalog_drafts'

export async function prepareBackgroundCatalogDraft(
  target: { type: Exclude<ItemType, 'post'>; id: number; locale: TranslationLocale },
  actorId: number, sourceHash: string, ownsLease?: OwnsTranslationClaim,
) {
  const { type, id, locale } = target
  const key = { type, itemId: id, locale }
  const claim = { type_itemId_locale: key }
  const readScope = async (reader: Prisma.TransactionClient = db) => {
    const [actor, locales, cards, exists, enabled, autoPublish] = await Promise.all([
      backgroundTranslationActor(reader, setting),
      backgroundTranslationLocales(reader, setting),
      itemCards([{ type, id }], reader, true),
      reader.catalogEdition.findUnique({ where: claim, select: { version: true } }),
      isModuleEnabled('ai-assistant', reader),
      backgroundPublicationEnabled(reader),
    ])
    const source = cards.get(type + ':' + id)
    if (!enabled || actor?.id !== actorId || !locales.includes(locale)
      || !source || source.access !== 'PUBLIC' || catalogDigest(source) !== sourceHash || exists) return null
    return { actor, source, autoPublish }
  }
  const saved = await withCatalogDraftClaim(key, async ownsClaim => {
    const stillOwns = async (reader: Prisma.TransactionClient = db) =>
      await ownsClaim(reader) && (!ownsLease || await ownsLease(reader))
    const before = await readScope()
    if (!before || !await stillOwns()) return false
    const { autoPublish } = before
    const signal = AbortSignal.timeout(90_000)
    const ensureCurrent = async () => {
      if (!await stillOwns() || (await readScope())?.autoPublish !== autoPublish) {
        throw new TranslationError('مجوز یا محتوای مرجع تغییر کرده است.', 409)
      }
    }
    let copy
    try {
      copy = await generateCatalogCopy(before.source, locale, signal, ensureCurrent,
        autoPublish ? (prompt, signal) => generateBackgroundCopy(prompt, signal, ensureCurrent) : undefined)
    } catch (error) {
      if (error instanceof TranslationError && error.status === 409) return false
      throw new TranslationError(autoPublish ? 'سرویس ترجمهٔ کاتالوگ آماده نیست.' : 'سرویس رایگان برای ترجمهٔ کاتالوگ آماده نیست.', 503)
    }
    if (!copy) throw new TranslationError('پاسخ سرویس ترجمهٔ کاتالوگ معتبر نیست.', 502)
    const publish = autoPublish && !copy.bodyDeferred

    try {
      return await db.$transaction(async tx => {
        const fresh = await readScope(tx)
        if (signal.aborted || fresh?.autoPublish !== autoPublish || !await stillOwns(tx)) return false
        const draft = { title: copy.title, summary: copy.summary, body: copy.body ?? '' }
        const inserted = await tx.catalogEdition.createMany({
          data: [{
            ...key, ...draft, editedBy: fresh.actor.id, sourceHash,
            translationBaseline: catalogTranslationBaseline(sourceHash, fresh.source, draft),
            ...(publish ? catalogLiveCopy(draft, sourceHash, fresh.actor.id) : {}),
          }],
          skipDuplicates: true,
        })
        if (!inserted.count) return false
        if (publish) await recordCatalogPublication(tx, key, 0)
        await auditSystemStrict({
          actor: fresh.actor, action: 'content.catalog.automatic', targetType: 'catalog',
          targetId: [locale, type, id].join(':'), metadata: { mode: publish ? 'scheduled-publication' : 'scheduled-draft' },
        }, tx)
        return publish ? 'published' as const : true
      }, { isolationLevel: 'Serializable' })
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2034') return false
      throw error
    }
  })
  return saved ?? false
}
