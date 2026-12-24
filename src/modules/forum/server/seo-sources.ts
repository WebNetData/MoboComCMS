import { db } from '@/platform/database/prisma'
import { cache } from 'react'
import { GROUP_PAGE_AUTOMATIC_KEYS, GUEST, postLimits } from '@/modules/forum/domain/community'
import { censorText } from '@/modules/forum/domain/discourse'
import { renderMarkdown } from '@/modules/forum/domain/markdown'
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

async function publicTagScope() {
  const categories = await visibleCategories(GUEST)
  return { threads: { some: { thread: listedTopicsInCategories(categories.map(row => row.id)) } } }
}

export const isPublicForumSeoTag = cache(async (name: string) => Boolean(await db.forumTag.findFirst({
  where: { ...(await publicTagScope()), name }, select: { id: true },
})))

export async function publicForumTagSitemapRows(after: number, take: number) {
  const rows = await db.forumTag.findMany({
    where: { ...(await publicTagScope()), id: { gt: after } },
    select: { id: true, name: true }, orderBy: { id: 'asc' }, take,
  })
  return rows.map(({ id, name }) => ({ id, path: `/forum/tag/${encodeURIComponent(name)}` }))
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
