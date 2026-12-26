import { recordMilestone } from '@/modules/automation/server/milestones'
import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { auditAdmin } from '@/platform/audit/server'
import { err, ok } from '@/platform/http/response'
import { readJsonObject } from '@/platform/http/read-json'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { requireAdmin } from '@/modules/identity/server/access'
import { normalizePersian } from '@/shared/text/persian'
import { catalogBodyText } from './catalog-search-text'
import { updateJsonSetting } from '@/modules/settings/server'
import { isModuleEnabled } from '@/extensions/server/modules'
import { freeGenerationReady } from '@/modules/ai/server/generation'
import { isTranslationLocale } from '../../domain/publication-locales'
import { MAX_CATALOG_REVIEW_BODY } from '../../domain/catalog-edition-limits'
import { itemCard, itemCards, latestItemCards, searchItemCards } from '../registry'
import { catalogDigest, catalogPath, catalogPublicationMatches, catalogType } from './catalog'
import { catalogBodyHtml, catalogBodyInput } from './catalog-body'
import { CatalogRefreshConflict, catalogTranslationBaseline, prepareCatalogRefresh, readCatalogTranslationBaseline } from './catalog-baseline'
import { generateCatalogRefresh } from './catalog-refresh'
import { automaticDraftLocales, siteEditions } from './editions'
import { glossary, glossaryKey } from './glossary'
import { backgroundTranslationLocales } from './background-authority'
import { catalogDraftCandidate, catalogText as text, generateCatalogCopy } from './catalog-generation'
import { withCatalogDraftClaim } from './generation-claims'

class CatalogRefreshChanged extends Error {}

const conflict = () => err('محتوا یا نسخهٔ ترجمه تغییر کرده است. دوباره بارگذاری کنید.', 409)

export async function POST(req: NextRequest) {
  const actor = await requireAdmin(req)
  if (!actor || actor.roleId != null) return err('دسترسی مدیریت کامل لازم است.', 403)
  if (!(await rateLimitStrict('catalog-editions:' + actor.id, 90, 60_000)).ok) return err('کمی صبر کنید.', 429)
  // A JSON-escaped UTF-16 code unit can consume six bytes. Reserve room for the rest of the draft.
  const input = await readJsonObject(req, 6 * (MAX_CATALOG_REVIEW_BODY + 1_000) + 2_000).catch(() => null)
  if (!input) return err('درخواست نامعتبر است.')
  const { type, locale, action, id, version } = input
  if (!catalogType(type) || !isTranslationLocale(locale) || !(await siteEditions()).codes.includes(locale))
    return err('زبان یا بخش فعال نیست.', 404)
  const audit = () =>
    auditAdmin({
      req,
      actor,
      action: 'content.catalog.' + action,
      targetType: 'catalog',
      targetId: [locale, type, id].join(':'),
    })
  if (action === 'terms') {
    const terms = text(input.terms, 4000)
    if (!terms && input.terms !== '') return err('واژه‌نامه نامعتبر است.')
    const saved = await updateJsonSetting(glossaryKey(locale), async (value) => {
      if ((value.terms ?? '') !== input.previous) return false
      value.terms = terms
      return true
    })
    if (!saved) return conflict()
    await audit()
    return ok({ terms })
  }
  if (action === 'queue' || action === 'automatic') {
    if (!(await automaticDraftLocales()).includes(locale)) return err('پیش‌نویس خودکار فعال نیست.', 403)
    if ((await backgroundTranslationLocales(undefined, 'background_catalog_drafts')).includes(locale)) {
      if (action === 'queue') return ok({ freeReady: true, nextAfter: 0, item: null })
      return err('پیش‌نویس کاتالوگ این زبان در صف پس‌زمینه تهیه می‌شود.', 409)
    }
    if (action === 'queue') {
      const after = Number(input.after)
      if (!Number.isSafeInteger(after) || after < 0 || after > 2147483647) return err('موقعیت صف نامعتبر است.')
      if (!(await isModuleEnabled('ai-assistant')) || !(await freeGenerationReady().catch(() => false)))
        return ok({ freeReady: false })
      const { item, nextAfter } = await catalogDraftCandidate(type, locale, after)
      return ok({
        freeReady: true,
        nextAfter, item: item ? { id: item.id, hash: catalogDigest(item) } : null,
      })
    }
  }
  if (action === 'list') {
    const q = text(input.q, 100)
    const cards = (q ? await searchItemCards(q, [type], 24, true) : await latestItemCards(type, 24, true)).filter(
      (c) => c.access === 'PUBLIC',
    )
    const rows = await db.catalogEdition.findMany({ where: { type, locale, itemId: { in: cards.map((c) => c.id) } } })
    return ok({
      terms: await glossary(locale),
      items: cards.map((card) => {
        const row = rows.find((r) => r.itemId === card.id)
        const hash = catalogDigest(card)
        return {
          id: card.id,
          source: card.title,
          original: [card.subtitle, card.summary].filter(Boolean).join('\n'),
          hash,
          version: row?.version ?? 0,
          title: row?.title ?? '',
          summary: row?.summary ?? '',
          body: row?.body ?? '',
          bodyHtml: row?.body ? catalogBodyHtml(row.body) : '',
          published: !!row?.publishedAt,
          current:
            !!row?.publishedAt &&
            row.liveHash === hash &&
            row.sourceHash === hash &&
            row.liveTitle === row.title &&
            row.liveSummary === row.summary &&
            row.liveBody === row.body,
          stale: !!row && row.sourceHash !== hash,
          refreshable: !!row?.translationBaseline && row.sourceHash !== hash,
          live: row?.publishedAt && catalogPublicationMatches(row, card) ? catalogPath(locale, card) : '',
        }
      }),
    })
  }
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0 || id > 2147483647) return err('شناسه نامعتبر است.')
  const source = await itemCard({ type, id }, true)
  if (!source || source.access !== 'PUBLIC') return err('محتوای عمومی یافت نشد.', 404)
  const sourceHash = catalogDigest(source)
  if (sourceHash !== input.hash) return conflict()
  const key = { type, itemId: id, locale }
  const old = await db.catalogEdition.findUnique({ where: { type_itemId_locale: key } })
  if (version !== (old?.version ?? 0)) return conflict()
  if (action === 'refresh') {
    if (!old || old.sourceHash === sourceHash) return conflict()
    const baseline = readCatalogTranslationBaseline(old.translationBaseline)
    if (baseline?.stamp !== old.sourceHash) {
      return err('برای این ترجمه مبنایی ثبت نشده است. پیش‌نویس را با محتوای مرجع تطبیق دهید و ذخیره کنید.', 409, { code: 'CATALOG_REFRESH_BASELINE_REQUIRED' })
    }
    try {
      const plan = prepareCatalogRefresh(baseline, source, old)
      if (!(await isModuleEnabled('ai-assistant'))) return err('دستیار فعال نیست.', 503)
      if (!(await rateLimitStrict('ai:translation:' + actor.id, 10, 600000)).ok) return err('محدودیت تولید ترجمه', 429)
      const signal = AbortSignal.any([req.signal, AbortSignal.timeout(90_000)])
      const ensureCurrent = async () => {
        signal.throwIfAborted()
        const [current, edition, operator, locales, aiEnabled] = await Promise.all([
          itemCard({ type, id }, true),
          db.catalogEdition.findUnique({ where: { type_itemId_locale: key }, select: { version: true } }),
          requireAdmin(req), siteEditions(), isModuleEnabled('ai-assistant'),
        ])
        if (!current || current.access !== 'PUBLIC' || catalogDigest(current) !== sourceHash
          || edition?.version !== old.version || operator?.id !== actor.id || operator.roleId != null
          || !locales.codes.includes(locale) || !aiEnabled) throw new CatalogRefreshChanged()
      }
      const copy = await generateCatalogRefresh(plan, source, old, locale, signal, ensureCurrent)
      if (!copy) return err('پاسخ سرویس رایگان ترجمه معتبر نبود.', 502)
      await ensureCurrent()
      return ok({ ...copy, bodyHtml: catalogBodyHtml(copy.body) })
    } catch (error) {
      if (error instanceof CatalogRefreshChanged) return conflict()
      if (error instanceof CatalogRefreshConflict) {
        const label = { title: 'عنوان', summary: 'خلاصه', body: 'متن تکمیلی' }[error.section]
        return err(`«${label}» به بازبینی دستی نیاز دارد. تغییر متن مرجع با ویرایش یا ساختار پیش‌نویس هم‌پوشانی دارد.`, 409, {
          code: 'CATALOG_REFRESH_CONFLICT', section: error.section,
        })
      }
      return err('ترجمهٔ رایگان قابل استفاده نبود.', 503)
    }
  }
  if (action === 'generate' || action === 'automatic') {
    if (action === 'automatic' && old) return conflict()
    if (!(await isModuleEnabled('ai-assistant'))) return err('دستیار فعال نیست.', 503)
    if (!(await rateLimitStrict('ai:translation:' + actor.id, 10, 600000)).ok) return err('محدودیت تولید ترجمه', 429)
    try {
      const signal = AbortSignal.any([req.signal, AbortSignal.timeout(90_000)])
      const ensureCurrent = async () => {
        const [current, operator, editions, enabled] = await Promise.all([
          itemCard({ type, id }, true), requireAdmin(req), siteEditions(), isModuleEnabled('ai-assistant'),
        ])
        if (!current || current.access !== 'PUBLIC' || catalogDigest(current) !== sourceHash
          || operator?.id !== actor.id || operator.roleId != null || !editions.codes.includes(locale) || !enabled) {
          throw new CatalogRefreshChanged()
        }
      }
      if (action === 'generate') {
        const copy = await generateCatalogCopy(source, locale, signal, ensureCurrent)
        if (copy) {
          await ensureCurrent()
          return ok({ ...copy, ...(copy.body ? { bodyHtml: catalogBodyHtml(copy.body) } : {}) })
        }
      } else {
        const saved = await withCatalogDraftClaim(key, async ownsClaim => {
          const fresh = await itemCard({ type, id }, true)
          if (!fresh || fresh.access !== 'PUBLIC' || catalogDigest(fresh) !== sourceHash ||
              await db.catalogEdition.findUnique({ where: { type_itemId_locale: key }, select: { version: true } }) ||
              (await backgroundTranslationLocales(undefined, 'background_catalog_drafts')).includes(locale)) return false
          const copy = await generateCatalogCopy(fresh, locale, signal, ensureCurrent)
          if (!copy) throw new Error('Invalid catalog translation')
          signal.throwIfAborted()
          const [current, enabled] = await Promise.all([requireAdmin(req), automaticDraftLocales()])
          if (current?.id !== actor.id || current.roleId != null || !enabled.includes(locale)) return false
          return db.$transaction(async tx => {
            if (!await ownsClaim(tx) || (await backgroundTranslationLocales(tx, 'background_catalog_drafts')).includes(locale)) return false
            const card = (await itemCards([{ type, id }], tx, true)).get(type + ':' + id)
            if (!card || card.access !== 'PUBLIC' || catalogDigest(card) !== sourceHash) return false
            const draft = { title: copy.title, summary: copy.summary, body: copy.body ?? '' }
            const result = await tx.catalogEdition.createMany({
              data: [{
                ...key, ...draft, editedBy: actor.id, sourceHash,
                translationBaseline: catalogTranslationBaseline(sourceHash, card, draft),
              }],
              skipDuplicates: true,
            })
            return result.count === 1
          }, { isolationLevel: 'Serializable' })
        })
        if (!saved) return conflict()
        await audit()
        return ok({ saved: true })
      }
    } catch (error) {
      if (error instanceof CatalogRefreshChanged) return conflict()
      /* No paid fallback or provider data in responses. */
    }
    return err('ترجمهٔ رایگان قابل استفاده نبود.', 503)
  }
  if (action !== 'publish' && action !== 'save' && action !== 'withdraw') return err('عملیات نامعتبر است.')
  const title = text(input.title, 200),
    summary = text(input.summary, 600),
    checkedBody = catalogBodyInput(input.body, MAX_CATALOG_REVIEW_BODY)
  if (action !== 'withdraw' && (!title || !summary || checkedBody === null))
    return err('عنوان، خلاصه و قالب متن تکمیلی را بررسی کنید.')
  const body = checkedBody ?? ''
  const draft = { title, summary, body }
  const previousBaseline = old?.translationBaseline ?? ''
  const data = {
    sourceHash, ...draft, editedBy: actor.id,
    ...(action === 'save' ? {
      translationBaseline: readCatalogTranslationBaseline(previousBaseline)?.stamp === sourceHash
        ? previousBaseline
        : catalogTranslationBaseline(sourceHash, source, draft),
    } : {}),
  }
  const live = {
    liveHash: sourceHash,
    liveTitle: title,
    liveSummary: summary,
    liveBody: body,
    liveSearchText: normalizePersian(catalogBodyText(body)),
    publishedAt: new Date(),
    publishedBy: actor.id,
  }
  if (
    action === 'publish' &&
    (!old || old.sourceHash !== sourceHash || old.title !== title || old.summary !== summary || old.body !== body)
  )
    return err('ابتدا نسخه را ذخیره و بازبینی کنید.', 409)
  if (
    action === 'publish' &&
    old?.publishedAt &&
    old.liveHash === sourceHash &&
    old.liveTitle === title &&
    old.liveSummary === summary &&
    old.liveBody === body
  )
    return ok({ saved: true, unchanged: true })
  if (old) {
    const changed = await db.$transaction(async (tx) => {
      const claim = await tx.catalogEdition.updateMany({
        where: { ...key, version: old.version },
        data: {
          version: { increment: 1 },
          ...(action === 'withdraw' ? { publishedAt: null, publishedBy: null } : action === 'publish' ? live : data),
        },
      })
      if (claim.count === 1 && action === 'publish') {
        await recordMilestone(tx, {
          name: 'catalog.published',
          id: [type, id, locale, old.version].join(':'),
          facts: { type, locale },
        })
      }
      return claim
    })
    if (changed.count !== 1) return conflict()
  } else if (action === 'save') {
    const created = await db.catalogEdition.createMany({ data: [{ ...key, ...data }], skipDuplicates: true })
    if (!created.count) return conflict()
  } else return conflict()
  await audit()
  return ok({ saved: true })
}
