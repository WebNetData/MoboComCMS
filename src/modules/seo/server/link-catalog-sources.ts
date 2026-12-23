import { db } from '@/platform/database/prisma'
import { itemKey, type ItemType } from '@/modules/content/domain/items'
import type { TranslationLocale } from '@/modules/content/domain/publication-locales'
import { catalogPath, catalogPublicationCards, catalogPublicationMatches, catalogType } from '@/modules/content/server/translations/catalog'
import { catalogBodyHtml } from '@/modules/content/server/translations/catalog-body'
import { catalogProfileRoutes } from '@/modules/content/server/translations/catalog-profile'

type Cursor = { type: string; itemId: number; locale: string }
type Scope = { includeText: true; kind?: Exclude<ItemType, 'post'> }
const windowSize = 24

/** Read the same approved bodies and current addresses as the guest catalog routes. */
export async function publishedCatalogAuditWindow(locales: readonly TranslationLocale[], after: Cursor | null, signal?: AbortSignal, scope?: Scope) {
  if (!locales.length) return { sources: [], next: null }
  signal?.throwIfAborted()
  const rows = await db.catalogEdition.findMany({
    where: { locale: { in: [...locales] }, type: scope?.kind, publishedAt: { not: null }, liveBody: { not: '' },
      ...(after && { OR: [
        { type: { gt: after.type } },
        { type: after.type, itemId: { gt: after.itemId } },
        { type: after.type, itemId: after.itemId, locale: { gt: after.locale } },
      ] }) },
    orderBy: [{ type: 'asc' }, { itemId: 'asc' }, { locale: 'asc' }], take: windowSize + 1,
    select: { type: true, itemId: true, locale: true, liveHash: true, liveTitle: true, liveBody: true },
  })
  const window = rows.slice(0, windowSize)
  if (!window.length) return { sources: [], next: null }
  const cards = await catalogPublicationCards(window.flatMap(row => catalogType(row.type) ? [{ type: row.type, id: row.itemId }] : []))
  const sources = await Promise.all(window.map(async row => {
    signal?.throwIfAborted()
    if (!catalogType(row.type)) return null
    const item = cards.get(itemKey({ type: row.type, id: row.itemId }))
    if (!item || item.access !== 'PUBLIC' || !catalogPublicationMatches(row, item)) return null
    const content = catalogBodyHtml(row.liveBody) || (scope?.includeText
      ? row.liveBody.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') : '')
    if (!content) return null
    const path = catalogPath(row.locale, item)
    const profile = await catalogProfileRoutes(row.type, row.itemId)
    if (profile && profile.links[row.locale] !== path) return null
    return { kind: row.type, title: row.liveTitle, path, content }
  }))
  const last = window.at(-1)
  const next = last && rows.length > windowSize ? { type: last.type, itemId: last.itemId, locale: last.locale } : null
  return { sources: sources.filter(row => row !== null), next }
}
