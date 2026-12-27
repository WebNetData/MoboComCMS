import { db } from '@/platform/database/prisma'
import { itemCards } from '@/modules/content/server/registry'
import { parseItemKey, type ItemRef } from '@/modules/content/domain/items'

export const MAX_ITEMS = 500
/** A staff collection is signed by the site. */
export const EDITORIAL_BYLINE = 'تحریریه'

export class CollectionError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}

export async function getCollection(id: number, viewerId: number | null, shareToken?: string, staff = false) {
  const row = await db.userCollection.findUnique({
    where: { id },
    include: { owner: { select: { name: true } }, collaborators: { include: { user: { select: { name: true, email: true } } } }, items: { orderBy: { position: 'asc' }, take: MAX_ITEMS, select: { id: true, itemType: true, itemId: true, position: true } }, _count: { select: { followers: true, reactions: true } } },
  })
  // Staff see the drafts of the collections written for the site; a member's private list stays the member's.
  const member = row && (row.staffAuthored ? staff : row.ownerId === viewerId || row.collaborators.some((entry) => entry.userId === viewerId))
  if (!row || (row.visibility === 'PRIVATE' && !member) || (row.visibility === 'UNLISTED' && !member && (!shareToken || shareToken !== row.shareToken))) throw new CollectionError('Collection unavailable', 404)
  const refs = row.items.map((item) => parseItemKey(`${item.itemType}:${item.itemId}`)).filter((ref): ref is ItemRef => !!ref)
  const cards = await itemCards(refs)
  return { id: row.id, staffAuthored: row.staffAuthored, ownerId: row.ownerId, ownerName: row.staffAuthored ? EDITORIAL_BYLINE : row.owner.name, title: row.title, description: row.description, cover: row.cover, shareToken: row.visibility === 'UNLISTED' ? row.shareToken : null, visibility: row.visibility, updatedAt: row.updatedAt, ...(staff && row.staffAuthored ? { publishAt: row.publishAt, scheduleError: row.scheduleError } : {}), followerCount: row._count.followers, reactionCount: row._count.reactions, canEdit: !!member, isOwner: viewerId === row.ownerId, members: viewerId === row.ownerId ? row.collaborators.map((entry) => ({ userId: entry.userId, name: entry.user.name, email: entry.user.email })) : [], items: row.items.flatMap((item) => { const card = cards.get(`${item.itemType}:${item.itemId}`); return card ? [{ id: item.id, position: item.position, card }] : [] }) }
}
