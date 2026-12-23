import { isModuleEnabled } from '@/extensions/server/modules'
import { db } from '@/platform/database/prisma'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'
import { viewerFor } from '@/modules/forum/server/community'
import { visibleCategories } from '@/modules/forum/server/forum'

export async function memberForumActivity(userId: number, take: number, includePosts: boolean) {
  if (!await isModuleEnabled('forum') || (await closedSectionPlugins()).has('forum')) return null
  const badgeScope = { userId, badge: { enabled: true } }
  const [posts, badges, totalBadges] = await Promise.all([
    includePosts ? recentPosts(userId, take) : [],
    db.forumUserBadge.findMany({
      where: badgeScope,
      orderBy: [{ grantedAt: 'desc' }, { id: 'desc' }],
      take: 12,
      select: { grantedAt: true, badge: { select: { slug: true, name: true, icon: true, tier: true } } },
    }),
    db.forumUserBadge.count({ where: badgeScope }),
  ])
  return { posts, badges, totalBadges }
}

async function recentPosts(userId: number, take: number) {
  const viewer = await viewerFor(userId, undefined, { initializeProfile: false })
  const categories = await visibleCategories(viewer)
  return db.forumPost.findMany({
    where: { userId, status: 'VISIBLE', thread: { status: 'VISIBLE', categoryId: { in: categories.map(category => category.id) } } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take,
    select: { id: true, postNumber: true, createdAt: true, thread: { select: { id: true, title: true } } },
  })
}
