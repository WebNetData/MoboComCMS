import { createHash } from 'node:crypto'
import { cache } from 'react'
import type { CatalogEdition } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { isItemType, itemKey, type ItemRef, type ItemType } from '../../domain/items'
import { isTranslationLocale, type TranslationLocale } from '../../domain/publication-locales'
import { itemCard, itemCards, type ItemCard } from '../registry'
import { siteEditions } from './editions'

export const catalogType = (value: unknown): value is Exclude<ItemType, 'post'> =>
  typeof value === 'string' && value !== 'post' && isItemType(value)
export const catalogPath = (locale: string, ref: ItemRef) => '/' + locale + '/catalog/' + ref.type + '/' + ref.id
export const catalogDigest = (item: ItemCard) =>
  createHash('sha256')
    .update(
      JSON.stringify([
        item.type,
        item.id,
        item.url,
        item.title,
        item.subtitle,
        item.summary,
        item.access,
        item.publishedAt,
      ]),
    )
    .digest('hex')

function project(row: CatalogEdition, item?: ItemCard) {
  if (
    !item ||
    item.access !== 'PUBLIC' ||
    !row.publishedAt ||
    row.liveHash !== catalogDigest(item) ||
    !isTranslationLocale(row.locale)
  )
    return null
  return {
    kind: 'catalog' as const,
    sourceId: item.id,
    locale: row.locale,
    title: row.liveTitle,
    summary: row.liveSummary,
    body: row.liveBody,
    path: catalogPath(row.locale, item),
    defaultPath: item.url,
    slug: item.slug,
    cover: item.image,
    publishedAt: row.publishedAt,
    updatedAt: row.publishedAt,
  }
}

export const catalogDetail = cache(async (type: string, id: number, locale: TranslationLocale) => {
  if (!catalogType(type) || !Number.isSafeInteger(id) || id <= 0 || id > 2147483647) return null
  const { codes } = await siteEditions()
  if (!codes.includes(locale)) return null
  const item = await itemCard({ type, id })
  if (!item || item.access !== 'PUBLIC') return null
  const rows = await db.catalogEdition.findMany({
    where: { type, itemId: id, locale: { in: codes }, publishedAt: { not: null } },
  })
  const visible = rows.map((row) => project(row, item)).filter((row) => row !== null)
  const current = visible.find((row) => row.locale === locale)
  return current ? { ...current, links: Object.fromEntries(visible.map((row) => [row.locale, row.path])) } : null
})

export const catalogList = cache(async (locale?: TranslationLocale, limit = 60) => {
  const { codes } = await siteEditions()
  if (!codes.length || (locale && !codes.includes(locale))) return []
  const output: NonNullable<ReturnType<typeof project>>[] = []
  for (let skip = 0; skip < 4000 && output.length < limit; skip += 100) {
    const rows = await db.catalogEdition.findMany({
      where: { locale: locale || { in: codes }, publishedAt: { not: null } },
      orderBy: [{ publishedAt: 'desc' }, { type: 'asc' }, { itemId: 'asc' }, { locale: 'asc' }],
      skip,
      take: 100,
    })
    const refs = rows.flatMap((row) => (catalogType(row.type) ? [{ type: row.type, id: row.itemId }] : []))
    if (refs.length) {
      const cards = await itemCards(refs)
      for (const row of rows) {
        if (!catalogType(row.type)) continue
        const entry = project(row, cards.get(itemKey({ type: row.type, id: row.itemId })))
        if (entry) output.push(entry)
      }
    }
    if (rows.length < 100) break
  }
  return output.slice(0, limit)
})
