import { db } from '@/platform/database/prisma'
import { flatten, TAXONOMIES, TAXONOMY_INFO } from '@/modules/taxonomy/domain/taxonomy'
import { publicCelebrities } from '@/modules/celebrities/server/celebrities'
import type { ItemType } from '@/modules/content/domain/items'
import { publicPlaylistSitemapRows, publicSoftwareReleaseSitemapRows } from '@/modules/media/server/queries'
import { publicStudioReviewSitemapRows } from '@/modules/studios/server/reviews'

// The entities of the site beyond its documents: forums a visitor may read, studios, film people, public
// collections and the category pages of every section. Each list is asked of the module that owns the
// entity, with that module's own rule for what a visitor may see, so nothing private is ever advertised.

export type SitemapEntry = { path: string; lastModified?: Date; changeFrequency: 'hourly' | 'daily' | 'weekly' | 'monthly'; priority: number; section?: ItemType | 'taxonomy' | 'forum-category' | 'directory' | 'software-release' | 'music-playlist' | 'studio-reviews' | 'forum-tag' | 'forum-related' }

const safe = async <T>(load: () => Promise<T[]>): Promise<T[]> => { try { return await load() } catch { return [] } }

/** Forums, topics, and details exposed by the forum's public visibility rules. */
export async function forumSitemap(): Promise<SitemapEntry[]> {
  const [{ listedTopicsInCategories, visibleCategories }, { GUEST }, { publicForumSeoDirectoryPaths, publicForumTagSitemapRows }, { publicEntityArchiveRows }] = await Promise.all([
    import('@/modules/forum/server/forum'), import('@/modules/forum/domain/community'), import('@/modules/forum/server/seo-sources'), import('@/modules/forum/server/related'),
  ])
  // What a visitor is shown already leaves out members-only forums and forums of a group.
  const [open, directories, tags, related] = await Promise.all([
    visibleCategories(GUEST), publicForumSeoDirectoryPaths(), publicForumTagSitemapRows(0, 5000), safe(() => publicEntityArchiveRows(0, 5000)),
  ])
  const threads = open.length ? await db.forumThread.findMany({ where: listedTopicsInCategories(open.map(forum => forum.id)), select: { id: true, lastPostAt: true }, orderBy: { lastPostAt: 'desc' }, take: 5000 }) : []
  return [
    ...open.map((forum) => ({ path: `/forum/c/${forum.slug}`, section: 'forum-category' as const, changeFrequency: 'daily' as const, priority: 0.5 })),
    ...threads.map((thread) => ({ path: `/forum/t/${thread.id}`, section: 'thread' as const, lastModified: thread.lastPostAt, changeFrequency: 'weekly' as const, priority: 0.4 })),
    ...directories.map(path => ({ path, section: 'directory' as const, changeFrequency: 'weekly' as const, priority: 0.4 })),
    ...tags.map(row => ({ path: row.path, section: 'forum-tag' as const, changeFrequency: 'weekly' as const, priority: 0.4 })),
    ...related.flatMap(({ path }) => path ? [{ path, section: 'forum-related' as const, changeFrequency: 'weekly' as const, priority: 0.4 }] : []),
  ]
}

/** Studios, film people, public collections and category pages: only those with something public behind them. */
export async function entitySitemap(now = new Date()): Promise<SitemapEntry[]> {
  const live = { status: 'PUBLISHED', publishedAt: { lte: now }, audienceGroups: '' }
  const [studios, people, collections, terms, releases, playlists, reviewArchives] = await Promise.all([
    safe(() => db.studio.findMany({ where: { OR: [{ gamesDeveloped: { some: live } }, { gamesPublished: { some: live } }, { softwareDeveloped: { some: live } }, { softwarePublished: { some: live } }] }, select: { id: true, updatedAt: true }, take: 5000 })),
    safe(() => db.cinemaPerson.findMany({ where: { credits: { some: { title: live } } }, select: { id: true }, take: 5000 })),
    safe(() => db.userCollection.findMany({ where: { visibility: { in: ['PUBLIC', 'EDITORIAL'] }, items: { some: {} } }, select: { id: true, updatedAt: true }, orderBy: { updatedAt: 'desc' }, take: 5000 })),
    safe(async () => {
      const { termTree } = await import('@/modules/taxonomy/server/taxonomy')
      const trees = await Promise.all(TAXONOMIES.map((taxonomy) => termTree(taxonomy).catch(() => [])))
      // A category page with nothing in it is not worth a crawl.
      return trees.flatMap(tree => flatten(tree)).filter(term => term.count > 0).map(term => ({ path: term.path }))
    }),
    safe(() => publicSoftwareReleaseSitemapRows(now, 0, 5000)),
    safe(() => publicPlaylistSitemapRows(0, 5000)),
    safe(() => publicStudioReviewSitemapRows(0, 5000)),
  ])
  const listed = new Set((await publicCelebrities(now).catch(() => [])).map((row) => row.cinemaPersonId))
  return [
    ...(studios.length ? [{ path: '/studios', section: 'directory' as const, changeFrequency: 'weekly' as const, priority: 0.5 }] : []),
    ...studios.map((row) => ({ path: `/studios/${row.id}`, section: 'studio' as const, lastModified: row.updatedAt, changeFrequency: 'weekly' as const, priority: 0.5 })),
    // A person with a public page redirects there, so only the others are listed under cinema.
    ...people.filter((row) => !listed.has(row.id)).map((row) => ({ path: `/cinema/people/${row.id}`, section: 'person' as const, changeFrequency: 'monthly' as const, priority: 0.4 })),
    ...(collections.length ? [{ path: '/collections', section: 'directory' as const, changeFrequency: 'daily' as const, priority: 0.5 }] : []),
    ...collections.map((row) => ({ path: `/collections/${row.id}`, lastModified: row.updatedAt, changeFrequency: 'weekly' as const, priority: 0.5 })),
    ...(terms.some(row => row.path.startsWith(TAXONOMY_INFO['music-language'].base + '/'))
      ? [{ path: TAXONOMY_INFO['music-language'].base, section: 'directory' as const, changeFrequency: 'weekly' as const, priority: 0.5 }] : []),
    ...terms.map((row) => ({ path: row.path, section: 'taxonomy' as const, changeFrequency: 'weekly' as const, priority: 0.5 })),
    ...releases.map(row => ({ path: row.path, section: 'software-release' as const, changeFrequency: 'monthly' as const, priority: 0.5 })),
    ...playlists.map(row => ({ path: row.path, section: 'music-playlist' as const, lastModified: row.updatedAt, changeFrequency: 'weekly' as const, priority: 0.5 })),
    ...reviewArchives.map(row => ({ path: row.path, section: 'studio-reviews' as const, changeFrequency: 'weekly' as const, priority: 0.4 })),
  ]
}
