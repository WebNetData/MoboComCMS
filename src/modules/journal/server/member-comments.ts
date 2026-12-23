import { db } from '@/platform/database/prisma'
import { isLivePost } from '@/modules/journal/domain/journal'
import type { Prisma } from '@prisma/client'
import { isModuleEnabled } from '@/extensions/server/modules'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'
import { hasRule } from '@/modules/membership/server/rules'
import { isPaid } from '@/modules/paywall/server/paywall'
import { tehranDay } from '@/shared/time/day'

/**
 * The member's own article comments, last changed first, whatever their moderation state
 * (placeholders left by a deletion are not theirs to see any more).
 * `post` is null when the article is not live (draft, scheduled or withdrawn), so its title
 * is not shown even to the commenter.
 */
export async function memberPostComments(userId: number, take: number) {
  const where = { userId, status: { not: 'DELETED' } }
  const [total, rows] = await Promise.all([
    db.postComment.count({ where }),
    db.postComment.findMany({
      where, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], take: Math.max(1, Math.min(500, Math.trunc(take) || 1)),
      select: { id: true, body: true, status: true, parentId: true, updatedAt: true, post: { select: { audienceGroups: true, slug: true, title: true, cover: true, status: true, publishedAt: true } } },
    }),
  ])
  return {
    total,
    comments: rows.map((row) => ({
      id: row.id, body: row.body, status: row.status, reply: row.parentId !== null, updatedAt: row.updatedAt,
      post: isLivePost(row.post) ? { title: row.post.title, url: `/blog/${encodeURIComponent(row.post.slug)}`, image: row.post.cover } : null,
    })),
  }
}

export async function hasPublicPostComment(reader: Pick<typeof db, 'postComment'>, userId: number) {
  return !!await reader.postComment.findFirst({
    where: {
      userId,
      status: 'APPROVED',
      body: { not: '' },
      post: { status: 'PUBLISHED', publishedAt: { lte: new Date() }, audienceGroups: '', access: 'PUBLIC' },
    },
    select: { id: true },
  })
}

/** At most one qualifying contribution to each public article can count in a mission period. */
export async function countMissionArticles(reader: Prisma.TransactionClient, userId: number, range: {
  since: Date; now: Date; start: string; next: string; target: number
}) {
  if (!await isModuleEnabled('journal', reader) || (await closedSectionPlugins(reader)).has('journal')) return 0
  const { since, now, start, next, target } = range
  let cursor = 0
  let count = 0
  const batchSize = 50
  while (count < target) {
    const approved = await reader.postComment.groupBy({
      by: ['postId'],
      where: { userId, status: 'APPROVED', body: { not: '' }, postId: { gt: cursor }, createdAt: { gte: since, lte: now },
        post: { status: 'PUBLISHED', publishedAt: { lte: now }, access: 'PUBLIC', audienceGroups: '',
          OR: [{ authorId: null }, { authorId: { not: userId } }] } },
      _max: { createdAt: true }, orderBy: { postId: 'asc' }, take: batchSize,
    })
    for (const { postId, _max } of approved) {
      if (!_max.createdAt) continue
      const day = tehranDay(_max.createdAt)
      if (day < start || day >= next) continue
      const article = { ownerType: 'post' as const, ownerId: postId }
      const [paid, restricted] = await Promise.all([isPaid([article], reader), hasRule([article], reader)])
      if (!paid && !restricted) count++
      if (count >= target) return count
    }
    if (approved.length < batchSize) break
    cursor = approved[approved.length - 1].postId
  }
  return count
}
