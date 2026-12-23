import type { Prisma } from '@prisma/client'
import { itemKey, type ItemType } from '@/modules/content/domain/items'
import { itemCards } from '@/modules/content/server/registry'
import { EXPERIENCE_KINDS } from '@/modules/reviews/domain/dimensions'
import { live as liveStudioTitle } from '@/modules/studios/server/queries'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'
import { getPublicExtensionRuntime } from '@/extensions/server/state'

type MedalReviewType = Extract<ItemType, 'title' | 'album' | 'track' | 'game' | 'software'>
type MedalFavoriteType = Extract<ItemType, 'studio' | 'person' | 'artist'>
const batchSize = 50

export async function hasPublishedExperiencedReview(reader: Prisma.TransactionClient, userId: number, types: readonly MedalReviewType[]) {
  for (const type of types) {
    let after = 0
    for (;;) {
      const rows = await reader.itemReview.findMany({
        where: { userId, itemType: type, status: 'APPROVED', body: { not: '' }, verified: { in: [...EXPERIENCE_KINDS] }, id: { gt: after } },
        orderBy: { id: 'asc' },
        select: { id: true, itemId: true },
        take: batchSize,
      })
      if (!rows.length) break
      const refs = rows.map(row => ({ type, id: row.itemId }))
      const cards = await itemCards(refs, reader)
      if (refs.some(ref => cards.get(itemKey(ref))?.access === 'PUBLIC')) return true
      if (rows.length < batchSize) break
      after = rows[rows.length - 1].id
    }
  }
  return false
}

/** Reuse the public item registry so a removed, private or disabled profile cannot earn a medal. */
export async function hasPublicFavorite(reader: Prisma.TransactionClient, userId: number, types: readonly MedalFavoriteType[]) {
  for (const type of types) {
    let after = 0
    for (;;) {
      const rows = await reader.itemFavorite.findMany({
        where: { userId, itemType: type, itemId: { gt: after } },
        orderBy: { itemId: 'asc' }, select: { itemId: true }, take: batchSize,
      })
      if (!rows.length) break
      const cards = await itemCards(rows.map(row => ({ type, id: row.itemId })), reader)
      const publicIds = [...cards.values()].filter(card => card.access === 'PUBLIC').map(card => card.id)
      if (publicIds.length) {
        if (type !== 'studio') return true
        const [runtime, closed] = await Promise.all([getPublicExtensionRuntime(reader), closedSectionPlugins(reader)])
        const live = liveStudioTitle(new Date())
        const open = (id: string) => !!runtime[id]?.enabled && !closed.has(id)
        const published = [
          ...(open('games') ? [{ gamesDeveloped: { some: live } }, { gamesPublished: { some: live } }] : []),
          ...(open('software') ? [{ softwareDeveloped: { some: live } }, { softwarePublished: { some: live } }] : []),
        ]
        if (published.length && await reader.studio.findFirst({
          where: { id: { in: publicIds }, OR: published }, select: { id: true },
        })) return true
      }
      if (rows.length < batchSize) break
      after = rows[rows.length - 1].itemId
    }
  }
  return false
}
