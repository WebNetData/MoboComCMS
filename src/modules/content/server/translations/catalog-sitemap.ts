import { db } from '@/platform/database/prisma'
import { itemKey, type ItemType } from '../../domain/items'
import type { TranslationLocale } from '../../domain/publication-locales'
import { catalogPath, catalogPublicationCards, catalogPublicationMatches } from './catalog'
import { siteEditions } from './editions'
import { catalogProfileRoutes } from './catalog-profile'

type CatalogType = Exclude<ItemType, 'post'>

export async function nextCatalogSitemapId(locale: TranslationLocale, type: CatalogType, after: number) {
  if (!(await siteEditions()).codes.includes(locale)) return null
  let cursor = after
  while (true) {
    const rows = await db.catalogEdition.findMany({
      where: { type, locale, itemId: { gt: cursor }, publishedAt: { not: null } },
      orderBy: { itemId: 'asc' }, take: 32, select: { itemId: true, liveHash: true },
    })
    if (!rows.length) return null
    const cards = await catalogPublicationCards(rows.map(({ itemId }) => ({ type, id: itemId })))
    for (const row of rows) {
      const card = cards.get(itemKey({ type, id: row.itemId }))
      if (card?.access !== 'PUBLIC' || !catalogPublicationMatches(row, card)) continue
      const profile = await catalogProfileRoutes(type, row.itemId)
      if (!profile || profile.links[locale] === catalogPath(locale, card)) return row.itemId
    }
    if (rows.length < 32) return null
    cursor = rows[rows.length - 1].itemId
  }
}

export async function catalogSitemapRows(locale: TranslationLocale, type: CatalogType, after: number, through: number) {
  const { codes } = await siteEditions()
  if (!codes.includes(locale)) return []
  const candidates = await db.catalogEdition.findMany({
    where: { type, locale, itemId: { gt: after, lte: through }, publishedAt: { not: null } },
    orderBy: { itemId: 'asc' }, select: { itemId: true },
  })
  return indexedCatalogEditions(locale, type, codes, candidates)
}

async function indexedCatalogEditions(locale: TranslationLocale, type: CatalogType, codes: TranslationLocale[], candidates: { itemId: number }[]) {
  if (!candidates.length) return []
  const [cards, editions] = await Promise.all([
    catalogPublicationCards(candidates.map(({ itemId }) => ({ type, id: itemId }))),
    db.catalogEdition.findMany({
      where: { type, locale: { in: codes }, itemId: { in: candidates.map(row => row.itemId) }, publishedAt: { not: null } },
      select: { itemId: true, locale: true, publishedAt: true, liveHash: true, liveTitle: true, liveSummary: true },
    }),
  ])
  const groups = new Map<number, typeof editions>()
  for (const edition of editions) {
    const group = groups.get(edition.itemId) ?? []
    group.push(edition)
    groups.set(edition.itemId, group)
  }
  const entries = []
  for (const { itemId } of candidates) {
    const card = cards.get(itemKey({ type, id: itemId }))
    if (!card || card.access !== 'PUBLIC') continue
    const matching = (groups.get(itemId) ?? []).filter(row => row.publishedAt && catalogPublicationMatches(row, card))
    const current = matching.find(row => row.locale === locale)
    if (!current?.publishedAt) continue
    const path = catalogPath(locale, card)
    const profile = await catalogProfileRoutes(type, itemId)
    if (profile && profile.links[locale] !== path) continue
    entries.push({
      path, defaultPath: profile?.defaultPath ?? card.url, updatedAt: current.publishedAt,
      title: current.liveTitle, summary: current.liveSummary, cover: card.image,
      links: profile?.links ?? Object.fromEntries(matching.map(row => [row.locale, catalogPath(row.locale, card)])),
    })
  }
  return entries
}

export async function sampleCatalogSitemapRows(locale: TranslationLocale, type: CatalogType, limit: number, after = 0) {
  const { codes } = await siteEditions()
  if (!codes.includes(locale)) return { entries: [], next: null }
  const rows = await db.catalogEdition.findMany({
    where: { type, locale, itemId: { gt: after }, publishedAt: { not: null } },
    orderBy: { itemId: 'asc' }, select: { itemId: true }, take: limit + 1,
  })
  return {
    entries: await indexedCatalogEditions(locale, type, codes, rows.slice(0, limit)),
    next: rows.length > limit ? rows[limit - 1].itemId : null,
  }
}
