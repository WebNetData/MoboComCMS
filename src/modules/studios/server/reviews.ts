import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { itemCards, publicItemTypes, type ItemCard } from '@/modules/content/server/registry'
import type { ItemRef } from '@/modules/content/domain/items'
import { isModuleEnabled } from '@/extensions/server/modules'

type ReviewRow = { id: number; itemType: string; itemId: number; userId: number; rating: number; body: string; createdAt: Date }
type ReviewSections = { games: boolean; software: boolean }

async function publicStudioReviewSources(enabled: ReviewSections, studioId?: number) {
  const active = await publicItemTypes()
  const now = new Date()
  const catalog = [
    { type: 'game', enabled: enabled.games, table: Prisma.sql`"GameTitle"` },
    { type: 'software', enabled: enabled.software, table: Prisma.sql`"SoftwareTitle"` },
  ] as const
  const fields = studioId === undefined
    ? Prisma.sql`item."developerStudioId", item."publisherStudioId"`
    : Prisma.sql`r."id", r."itemType", r."itemId", r."userId", r."rating", r."body", r."createdAt"`
  const scope = studioId === undefined
    ? Prisma.sql`AND (item."developerStudioId" IS NOT NULL OR item."publisherStudioId" IS NOT NULL)`
    : Prisma.sql`AND (item."developerStudioId" = ${studioId} OR item."publisherStudioId" = ${studioId})`
  return catalog.filter(source => source.enabled && active.includes(source.type)).map(({ type, table }) => Prisma.sql`
    SELECT ${fields}
    FROM "ItemReview" AS r JOIN ${table} AS item ON item."id" = r."itemId"
    WHERE r."itemType" = ${type} AND r."status" = 'APPROVED' AND r."body" <> ''
      AND item."status" = 'PUBLISHED' AND item."publishedAt" <= ${now} AND item."audienceGroups" = ''
      ${scope}
  `)
}

/** Approved text reviews across every public product of one studio. */
export async function studioProductReviews(studioId: number, enabled: ReviewSections, input: { page?: number; size?: number } = {}) {
  const empty = { items: [], total: 0, page: 1, pages: 1 }
  if (!Number.isSafeInteger(studioId) || studioId < 1) return empty
  const sources = await publicStudioReviewSources(enabled, studioId)
  if (!sources.length) return empty
  const size = Math.max(1, Math.min(20, Math.trunc(input.size || 8)))
  const totalRows = await db.$queryRaw<{ total: bigint }[]>(Prisma.sql`
    SELECT COUNT(*) AS total FROM (${Prisma.join(sources, ' UNION ALL ')}) AS related
  `)
  const total = Number(totalRows[0]?.total || 0)
  const pages = Math.max(1, Math.ceil(total / size))
  const page = Math.min(pages, Math.max(1, Math.min(500, Math.trunc(input.page || 1))))
  const rows = await db.$queryRaw<ReviewRow[]>(Prisma.sql`
    SELECT related.* FROM (${Prisma.join(sources, ' UNION ALL ')}) AS related
    ORDER BY related."createdAt" DESC, related."id" DESC LIMIT ${size} OFFSET ${(page - 1) * size}
  `)
  const refs = rows.map((row): ItemRef => ({ type: row.itemType === 'game' ? 'game' : 'software', id: row.itemId }))
  const [cards, users] = await Promise.all([
    itemCards(refs),
    db.user.findMany({ where: { id: { in: rows.map((row) => row.userId) } }, select: { id: true, name: true } }),
  ])
  const names = new Map(users.map((user) => [user.id, user.name || 'کاربر موبوکام']))
  const items = rows.flatMap((row): { id: number; item: ItemCard; body: string; rating: number; author: string; createdAt: Date }[] => {
    const item = cards.get(`${row.itemType}:${row.itemId}`)
    return item ? [{ id: row.id, item, body: row.body, rating: row.rating, author: names.get(row.userId) || 'کاربر موبوکام', createdAt: new Date(row.createdAt) }] : []
  })
  return { items, total, page, pages }
}

export async function publicStudioReviewSitemapRows(after: number, take: number) {
  if (!await isModuleEnabled('reviews')) return []
  const sources = await publicStudioReviewSources({ games: true, software: true })
  if (!sources.length) return []
  const rows = await db.$queryRaw<{ id: number }[]>(Prisma.sql`
    WITH related AS (${Prisma.join(sources, ' UNION ALL ')})
    SELECT "id" FROM "Studio"
    WHERE "id" > ${after} AND "id" IN (
      SELECT "developerStudioId" FROM related
      UNION
      SELECT "publisherStudioId" FROM related
    )
    ORDER BY "id" ASC LIMIT ${take}
  `)
  return rows.map(({ id }) => ({ id: Number(id), path: `/studios/${id}/reviews` }))
}
