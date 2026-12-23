import { itemKey, type ItemRef } from '@/modules/content/domain/items'
import { db } from '@/platform/database/prisma'
import { catalogPath, catalogPublicationCards, catalogPublicationMatches, catalogType } from './catalog'
import { siteEditions } from './editions'

export async function catalogLanguagePaths(ref: ItemRef) {
  if (!catalogType(ref.type)) return {}
  const { codes } = await siteEditions()
  if (!codes.length) return {}
  const rows = await db.catalogEdition.findMany({
    where: { type: ref.type, itemId: ref.id, locale: { in: codes }, publishedAt: { not: null } },
    select: { locale: true, liveHash: true },
  })
  if (!rows.length) return {}
  const item = (await catalogPublicationCards([ref])).get(itemKey(ref))
  if (!item || item.access !== 'PUBLIC') return {}
  return Object.fromEntries(
    rows.filter(row => catalogPublicationMatches(row, item)).map(row => [row.locale, catalogPath(row.locale, item)]),
  )
}
