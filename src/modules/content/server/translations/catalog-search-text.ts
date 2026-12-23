import { isModuleEnabled } from '@/extensions/server/modules'
import { db } from '@/platform/database/prisma'
import { normalizePersian } from '@/shared/text/persian'
import { plainText } from '@/shared/text/plain'

export function catalogBodyText(body: string) {
  return plainText(body.replace(/<\/(td|th|pre|figcaption|caption)\s*>/gi, '$& '))
}

export async function backfillCatalogSearchText() {
  if (!await isModuleEnabled('search')) return 0
  const rows = await db.catalogEdition.findMany({
    where: { liveSearchText: null, publishedAt: { not: null } },
    select: { type: true, itemId: true, locale: true, version: true, updatedAt: true, liveBody: true },
    orderBy: [{ type: 'asc' }, { itemId: 'asc' }, { locale: 'asc' }],
    take: 64,
  })
  let indexed = 0
  for (const { type, itemId, locale, version, updatedAt, liveBody } of rows) {
    const result = await db.catalogEdition.updateMany({
      where: { type, itemId, locale, version, updatedAt, liveSearchText: null, publishedAt: { not: null } },
      data: { liveSearchText: normalizePersian(catalogBodyText(liveBody)), updatedAt },
    })
    indexed += result.count
  }
  return indexed
}
