import { db } from '@/platform/database/prisma'
import { isModuleEnabled } from '@/extensions/server/modules'
import type { FollowingCard, FollowingKind } from '../domain/following'
import { itemPath, itemKey } from '@/modules/content/domain/items'
import { itemCard, itemCards } from '@/modules/content/server/registry'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'
import { livePostWhere } from '@/modules/journal/domain/journal'
import { blockedIds, follow, relationBetween, unfollow } from '@/modules/identity/server/profile'
import { canFollow, ProfileError } from '@/modules/identity/domain/profile'
import { favoriteOf, setFavorite } from '@/modules/reviews/server/reviews'

const PAGE_SIZE = 18

async function authorForPost(postId: number, authorId: number) {
  if (!await isModuleEnabled('journal') || (await closedSectionPlugins()).has('journal')) return null
  return db.post.findFirst({
    where: {
      id: postId, authorId, ...livePostWhere(),
      author: { is: { status: 'ACTIVE', erasedAt: null } },
    },
    select: { authorId: true },
  })
}

export async function authorFollowState(memberId: number | null, authorId: number, postId: number) {
  if (memberId === authorId || !await authorForPost(postId, authorId)) return null
  if (!memberId) return { following: false }
  const relation = await relationBetween(memberId, authorId)
  return canFollow(relation) ? { following: relation.following } : null
}

export async function businessFollowState(memberId: number | null, id: number) {
  const ref = { type: 'business', id } as const
  if (!await isModuleEnabled('reviews') || !await itemCard(ref)) return null
  return { following: memberId !== null && !!await favoriteOf(memberId, ref) }
}

export async function setFollowing(memberId: number, kind: FollowingKind, id: number, on: boolean, postId: number) {
  if (kind !== 'author') {
    const ref = { type: kind, id }
    if (on) {
      // Creating an artist follow stays on its public profile, with its own notification controls.
      if (kind !== 'business') throw new ProfileError('هنرمند را از صفحهٔ خودش دنبال کنید', 400)
      const result = await setFavorite(memberId, ref, { on: true, notify: false })
      return !!result.favorite
    }
    // Member cleanup remains available if the destination or Reviews is disabled.
    await setFavorite(memberId, ref, { on: false }, { allowRemovalWhileDisabled: true })
    return false
  }
  if (on) {
    if (!postId || !await authorForPost(postId, id)) throw new ProfileError('نویسندهٔ این مقاله پیدا نشد', 404)
    await follow(memberId, id)
    return true
  }
  await unfollow(memberId, id)
  return false
}

async function followedAuthors(memberId: number, after?: number) {
  if (!await isModuleEnabled('journal') || (await closedSectionPlugins()).has('journal')) {
    return { items: [], next: null }
  }
  const live = livePostWhere()
  const hidden = await blockedIds(memberId)
  const rows = await db.userFollow.findMany({
    where: {
      followerId: memberId, id: after === undefined ? undefined : { lt: after }, followingId: { notIn: hidden },
      following: { status: 'ACTIVE', erasedAt: null, posts: { some: live } },
    },
    orderBy: { id: 'desc' },
    take: PAGE_SIZE + 1,
    select: {
      id: true, followingId: true, following: {
        select: {
          name: true,
          posts: { where: live, orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
            take: 1, select: { id: true, slug: true } },
        },
      },
    },
  })
  const items = rows.slice(0, PAGE_SIZE).map<FollowingCard | null>(row => {
    const author = row.following
    const post = author.posts[0]
    if (!post) return null
    return { id: row.followingId, title: author.name || 'نویسندهٔ مجله', url: itemPath('post', post) }
  })
  return { items: items.filter(row => row !== null), next: rows.length > PAGE_SIZE ? rows[PAGE_SIZE - 1].id : null }
}

export async function memberFollowing(memberId: number, kind: FollowingKind, after?: number) {
  if (kind === 'author') return followedAuthors(memberId, after)
  const rows = await db.itemFavorite.findMany({
    where: { userId: memberId, itemType: kind, itemId: after === undefined ? undefined : { lt: after } },
    orderBy: { itemId: 'desc' },
    take: PAGE_SIZE + 1,
    select: { itemId: true },
  })
  const refs = rows.slice(0, PAGE_SIZE).map(row => ({ type: kind, id: row.itemId }))
  const cards = await itemCards(refs)
  return {
    items: refs.map<FollowingCard>(ref => {
      const card = cards.get(itemKey(ref))
      return { id: ref.id, title: card?.title ?? '', titleEn: card?.titleEn, url: card?.url ?? null }
    }),
    next: rows.length > PAGE_SIZE ? rows[PAGE_SIZE - 1].itemId : null,
  }
}
