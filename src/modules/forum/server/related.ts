import { cache } from 'react'
import { db } from '@/platform/database/prisma'
import { isModuleEnabled } from '@/extensions/server/modules'
import { itemKey, type ItemRef } from '@/modules/content/domain/items'
import { itemCard, itemCards } from '@/modules/content/server/registry'
import { GUEST } from '@/modules/forum/domain/community'
import { listedTopicsInCategories, visibleCategories } from '@/modules/forum/server/forum'

export const ENTITY_TOPIC_TYPES = ['game', 'software', 'studio'] as const
export type EntityTopicType = typeof ENTITY_TOPIC_TYPES[number]
export type EntityTopicKind = 'QUESTION' | 'DISCUSSION'
const topicKinds = ['QUESTION', 'DISCUSSION']

export function entityTopicRef(type: string, id: number): ItemRef | null {
  return ENTITY_TOPIC_TYPES.includes(type as EntityTopicType) && Number.isInteger(id) && id > 0 && id <= 2_147_483_647
    ? { type: type as EntityTopicType, id } : null
}

export const entityArchivePath = ({ type, id }: ItemRef) => `/forum/related/${type}/${id}`

/** Product hubs may only surface topics visible to an anonymous visitor. */
export async function publicEntityCategoryIds() {
  const everyone = await db.forumGroup.findUnique({ where: { automatic: 'everyone' }, select: { id: true } })
  const categories = await visibleCategories({ ...GUEST, groupIds: everyone ? [everyone.id] : [] })
  return categories.map((category) => category.id)
}

const relatedSubject = cache(async (type: ItemRef['type'], id: number) => {
  const ref = entityTopicRef(type, id)
  if (!ref || !await isModuleEnabled('forum')) return null
  const [item, categories] = await Promise.all([itemCard(ref), publicEntityCategoryIds()])
  return item ? { item, where: { ...listedTopicsInCategories(categories), itemType: ref.type, itemId: ref.id } } : null
})

const relatedArchive = cache(async (type: ItemRef['type'], id: number) => {
  const source = await relatedSubject(type, id)
  if (!source) return null
  const groups = await db.forumThread.groupBy({ by: ['kind'], where: { ...source.where, kind: { in: topicKinds } }, _count: { _all: true } })
  const totals = new Map(groups.map(row => [row.kind, row._count._all]))
  const defaultKind: EntityTopicKind = !totals.get('QUESTION') && totals.has('DISCUSSION') ? 'DISCUSSION' : 'QUESTION'
  return { ...source, totals, defaultKind, indexable: source.item.access === 'PUBLIC' && totals.size > 0 }
})

export async function entityArchiveSeo(ref: ItemRef) {
  const archive = await relatedArchive(ref.type, ref.id)
  return archive ? { title: archive.item.title, indexable: archive.indexable } : null
}

export async function publicEntityArchiveRows(after: number, take: number) {
  if (!await isModuleEnabled('forum')) return []
  const categories = await publicEntityCategoryIds()
  const rows = await db.forumThread.groupBy({
    by: ['itemType', 'itemId'], where: { ...listedTopicsInCategories(categories), itemType: { in: [...ENTITY_TOPIC_TYPES] },
      itemId: { not: null }, kind: { in: topicKinds } },
    _min: { id: true }, having: { id: { _min: { gt: after } } }, orderBy: { _min: { id: 'asc' } }, take,
  })
  const entries = rows.flatMap(row => {
    const ref = entityTopicRef(row.itemType ?? '', row.itemId ?? 0)
    return ref && row._min.id !== null ? [{ ref, id: row._min.id }] : []
  })
  const cards = await itemCards(entries.map(row => row.ref))
  return entries.map(({ ref, id }) => ({ id, path: cards.get(itemKey(ref))?.access === 'PUBLIC' ? entityArchivePath(ref) : null }))
}

export async function entityTopics(ref: ItemRef, kind: EntityTopicKind | undefined, page = 1, size = 6) {
  const archive = kind === undefined ? await relatedArchive(ref.type, ref.id) : null
  const source = archive ?? await relatedSubject(ref.type, ref.id)
  if (!source) return null
  const activeKind = kind ?? archive?.defaultKind ?? 'QUESTION'
  const safeSize = Math.max(1, Math.min(20, size))
  const safePage = Math.max(1, Math.min(500, Math.trunc(page) || 1))
  const where = { ...source.where, kind: activeKind }
  const total = archive ? archive.totals.get(activeKind) ?? 0 : await db.forumThread.count({ where })
  const pages = Math.max(1, Math.ceil(total / safeSize))
  const current = Math.min(safePage, pages)
  const topics = await db.forumThread.findMany({ where, orderBy: [{ lastPostAt: 'desc' }, { id: 'desc' }], skip: (current - 1) * safeSize, take: safeSize, select: { id: true, title: true, replyCount: true, solvedPostId: true, lastPostAt: true } })
  return { item: source.item, kind: activeKind, indexable: archive?.indexable ?? false, topics, total, page: current, pages }
}
