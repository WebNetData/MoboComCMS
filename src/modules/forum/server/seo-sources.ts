import { db } from '@/platform/database/prisma'
import { cache } from 'react'
import { isModuleEnabled } from '@/extensions/server/modules'
import { GROUP_PAGE_AUTOMATIC_KEYS, GUEST, postLimits } from '@/modules/forum/domain/community'
import { censorText } from '@/modules/forum/domain/discourse'
import { renderMarkdown } from '@/modules/forum/domain/markdown'
import { normalizePrivacy } from '@/modules/identity/domain/profile'
import { getForumSettings } from './community'
import { listedTopicsInCategories, visibleCategories } from './forum'

const batchSize = 24

export type ForumSeoSource = { path: string; title: string; content: string; postNumber?: number }
type SourceWindow = { sources: ForumSeoSource[]; next: number | null }
type WindowReader = (after: number, signal?: AbortSignal) => Promise<SourceWindow>

function pagedSources<Row extends { id: number }>(rows: Row[], source: (row: Row) => ForumSeoSource): SourceWindow {
  return {
    sources: rows.slice(0, batchSize).map(source),
    next: rows.length > batchSize ? rows[batchSize - 1].id : null,
  }
}

async function publicThreadReader(threadId?: number): Promise<WindowReader> {
  const categoryIds = (await visibleCategories(GUEST)).map(row => row.id)
  if (!categoryIds.length) return async () => ({ sources: [], next: null })
  const settings = await getForumSettings()
  const censored = settings.watchedWords.censor
  return async (after, signal) => {
    signal?.throwIfAborted()
    const posts = await db.forumPost.findMany({
      where: {
        id: { gt: after }, status: 'VISIBLE', ...(threadId !== undefined && { threadId }),
        thread: listedTopicsInCategories(categoryIds),
      },
      select: { id: true, threadId: true, postNumber: true, content: true, thread: { select: { title: true } }, user: { select: {
        role: true, status: true, forumProfile: { select: { trustLevel: true } },
      } } },
      take: batchSize + 1, orderBy: { id: 'asc' },
    })
    return pagedSources(posts, row => {
      const { role, status, forumProfile } = row.user
      const { images } = postLimits(forumProfile?.trustLevel ?? 0, settings, role === 'ADMIN' && status === 'ACTIVE')
      return {
        path: `/forum/t/${row.threadId}`,
        title: censorText(row.thread.title, censored),
        postNumber: row.postNumber,
        content: renderMarkdown(censorText(row.content, censored), { images }),
      }
    })
  }
}

const publicSeoGroup = {
  visibility: 'PUBLIC', clubCategoryId: null,
  OR: [{ automatic: null }, { automatic: { in: GROUP_PAGE_AUTOMATIC_KEYS } }],
}

export const isPublicForumSeoGroup = cache(async (slug: string) => Boolean(await db.forumGroup.findFirst({
  where: { ...publicSeoGroup, slug }, select: { id: true },
})))

/** Use the same guest visibility as the public badge and group routes.
 * Keep the search alternatives separate from the automatic-group restriction. */
export async function publicForumPageRows(kind: 'badge' | 'group', take: number, filter: {
  ids?: number[]; exclude?: number[]; query?: string
}) {
  const term = filter.query?.trim()
  const search = term && { contains: term, mode: 'insensitive' as const }
  const options = {
    select: { id: true, slug: true, name: true }, orderBy: { id: 'asc' as const }, take,
  }
  const where = {
    id: { in: filter.ids, notIn: filter.exclude },
    ...(search && { OR: [{ name: search }, { slug: search }] }),
  }
  return kind === 'group'
    ? db.forumGroup.findMany({ ...options, where: { AND: [publicSeoGroup, where] } })
    : db.forumBadge.findMany({ ...options, where: { ...where, enabled: true } })
}

/** Topic selectors expose the same censored heading as the thread owner.
 * Resolve IDs against guest-readable categories even for a signed-in moderator. */
export async function publicForumTopicRows(take: number, filter: {
  ids?: number[]; exclude?: number[]; query?: string
}) {
  const [categories, settings] = await Promise.all([visibleCategories(GUEST), getForumSettings()])
  const query = filter.query?.trim()
  const id = query && /^[1-9]\d{0,8}$/.test(query) ? Number(query) : undefined
  const rows = await db.forumThread.findMany({
    where: {
      ...listedTopicsInCategories(categories.map(row => row.id)),
      posts: { some: { postNumber: 1, status: 'VISIBLE' } },
      id: { in: filter.ids, notIn: filter.exclude, equals: id },
      ...(query && !id && { title: { contains: query, mode: 'insensitive' } }),
    },
    orderBy: { id: 'desc' }, select: { id: true, title: true }, take,
  })
  return rows.map(row => ({ id: row.id, title: censorText(row.title, settings.watchedWords.censor), slug: String(row.id) }))
}

async function publicTagScope() {
  const categories = await visibleCategories(GUEST)
  return { threads: { some: { thread: listedTopicsInCategories(categories.map(row => row.id)) } } }
}

export const publicForumTagId = cache(async (name: string) => {
  const row = await db.forumTag.findFirst({
    where: { ...(await publicTagScope()), name }, select: { id: true },
  })
  return row?.id
})

export const isPublicForumSeoTag = async (name: string) => !!await publicForumTagId(name)

export async function publicForumTagRows(after: number, take: number, filter?: {
  ids?: number[]; exclude?: number[]; query?: string
}) {
  return db.forumTag.findMany({
    where: {
      ...(await publicTagScope()),
      id: { gt: after, in: filter?.ids, notIn: filter?.exclude },
      ...(filter?.query && { name: { contains: filter.query } }),
    },
    select: { id: true, name: true }, orderBy: { id: 'asc' }, take,
  })
}

export async function publicForumTagSitemapRows(after: number, take: number) {
  const rows = await publicForumTagRows(after, take)
  return rows.map(({ id, name }) => ({ id, path: `/forum/tag/${encodeURIComponent(name)}` }))
}

const profileSeoSelect = { userId: true, username: true, bio: true, user: { select: {
  name: true, userProfile: { select: { username: true, privacy: true } },
} } } as const

function publicForumAuthor(categoryIds: number[]) {
  return { status: 'ACTIVE', erasedAt: null, forumPosts: { some: { status: 'VISIBLE', thread: {
    ...listedTopicsInCategories(categoryIds), posts: { some: { postNumber: 1, status: 'VISIBLE' } },
  } } } }
}

type SeoProfile = { username: string; user: { userProfile: { username: string; privacy: string } | null } }

function forumProfileSeoPath(row: SeoProfile, community: boolean) {
  const identity = row.user.userProfile
  if (normalizePrivacy(identity?.privacy).profile !== 'PUBLIC') return null
  return community && identity?.username === row.username ? `/u/${encodeURIComponent(identity.username)}` : `/forum/u/${encodeURIComponent(row.username)}`
}

export const forumProfileSeo = cache(async (username: string) => {
  const [row, forum, community] = await Promise.all([
    db.forumProfile.findFirst({ where: { username: username.toLowerCase(), user: { status: 'ACTIVE', erasedAt: null } }, select: profileSeoSelect }),
    isModuleEnabled('forum'), isModuleEnabled('community'),
  ])
  if (!row || !forum) return null
  const path = forumProfileSeoPath(row, community)
  const publicActivity = path?.startsWith('/forum/') && Boolean(await db.forumPost.findFirst({
    where: { userId: row.userId, ...publicForumAuthor((await visibleCategories(GUEST)).map(row => row.id)).forumPosts.some },
    select: { id: true },
  }))
  return { username: row.username, title: `${row.user.name || row.username} (@${row.username}) — تالار گفتمان`,
    description: path ? row.bio.slice(0, 160) || undefined : undefined, path, indexable: Boolean(publicActivity) }
})

export async function publicForumProfileSeoRows(after: number, take: number) {
  if (!await isModuleEnabled('forum')) return []
  const [categories, community] = await Promise.all([visibleCategories(GUEST), isModuleEnabled('community')])
  const rows = await db.forumProfile.findMany({
    where: { userId: { gt: after }, user: publicForumAuthor(categories.map(row => row.id)) },
    select: profileSeoSelect, orderBy: { userId: 'asc' }, take,
  })
  return rows.map(row => ({ id: row.userId, path: forumProfileSeoPath(row, community) }))
}

/** Public detail pages that can be inspected without member data. */
export async function publicForumSeoDirectoryPaths() {
  const [groups, badges] = await Promise.all([
    db.forumGroup.findMany({ where: publicSeoGroup, select: { slug: true } }),
    db.forumBadge.findMany({ where: { enabled: true }, select: { slug: true } }),
  ])
  return [
    ...groups.map(({ slug }) => `/forum/g/${slug}`),
    ...badges.map(({ slug }) => `/forum/badges/${slug}`),
  ]
}

async function readPublicGroupWindow(after: number, signal?: AbortSignal): Promise<SourceWindow> {
  signal?.throwIfAborted()
  const groups = await db.forumGroup.findMany({
    where: {
      ...publicSeoGroup, id: { gt: after }, description: { not: '' },
    },
    select: { id: true, slug: true, name: true, description: true },
    take: batchSize + 1, orderBy: { id: 'asc' },
  })
  return pagedSources(groups, group => ({
    path: '/forum/g/' + encodeURIComponent(group.slug),
    title: group.name,
    content: renderMarkdown(group.description, { images: false }),
  }))
}

export async function readPublicForumSeoWindow(kind: 'posts' | 'groups', after: number, signal?: AbortSignal) {
  const read = kind === 'posts' ? await publicThreadReader() : readPublicGroupWindow
  return read(after, signal)
}

/** A selected topic has its own cursor, independent of the site's inbound source window. */
export async function readPublicForumTopicSeoWindow(threadId: number, after: number, signal?: AbortSignal) {
  return (await publicThreadReader(threadId))(after, signal)
}

async function* publicBatches(read: WindowReader, signal?: AbortSignal) {
  let after = 0
  while (true) {
    const { sources, next } = await read(after, signal)
    if (sources.length) yield sources
    if (next === null) return
    after = next
  }
}

/** Markdown bodies visible to guests through the forum's public listings. */
export async function* publicForumSeoBatches(signal?: AbortSignal) {
  yield* publicBatches(await publicThreadReader(), signal)
  yield* publicBatches(readPublicGroupWindow, signal)
}
