import { recentViewPreview } from '@/modules/content/server/recent-views'
import { memberForumActivity } from '@/modules/forum/server/member-activity'
import { memberReviewPage } from './reviews'
import { accountOf } from './viewer-account'

export type ActivityFilter = 'all' | 'views' | 'contributions'
export type ActivityItem = { key: string; kind: 'view' | 'review' | 'comment' | 'topic' | 'reply'; title: string; href: string; at: Date }
const pageSize = 10

export async function memberActivity(userId: number | null, filter: ActivityFilter) {
  if (!userId || !await accountOf(userId)) return null
  const [views, reviews, forum] = await Promise.all([
    filter === 'contributions' ? [] : recentViewPreview(userId, pageSize).then(result => result.items),
    filter === 'views' ? [] : memberReviewPage(userId, 1).then(result => result.reviews),
    memberForumActivity(userId, pageSize, filter !== 'views'),
  ])
  const items: ActivityItem[] = [
    ...views.map((item): ActivityItem => ({
      key: `view:${item.type}:${item.id}`, kind: 'view', title: item.title, href: item.url, at: item.viewedAt,
    })),
    ...reviews.map((review): ActivityItem => ({
      key: `review:${review.key}`, kind: review.kind === 'comment' ? 'comment' : 'review',
      title: review.target?.title ?? '', href: '/dashboard/reviews', at: review.updatedAt,
    })),
    ...(forum?.posts ?? []).map((post): ActivityItem => ({
      key: `forum:${post.id}`, kind: post.postNumber === 1 ? 'topic' : 'reply', title: post.thread.title,
      href: `/forum/t/${post.thread.id}?post=${post.postNumber}`, at: post.createdAt,
    })),
  ]
  items.sort((left, right) => right.at.getTime() - left.at.getTime() || left.key.localeCompare(right.key, 'en'))
  return { items: items.slice(0, pageSize), achievements: forum ? { badges: forum.badges, total: forum.totalBadges } : null }
}
