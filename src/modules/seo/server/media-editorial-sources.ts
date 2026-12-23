import { isModuleEnabled } from '@/extensions/server/modules'
import { getMusicSettings } from '@/modules/music/server/admin'
import { accessFor } from '@/modules/paywall/server/paywall'
import { editorialLinkSections, type EditorialLinkSection } from '@/modules/seo/domain/edition-audit'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'
import { db } from '@/platform/database/prisma'
import { contentPath } from '@/platform/routing/aliases'
import { renderEditorialText } from '@/shared/content/sanitize'

const pageSize = 24
const guest = { userId: null, member: false }
type EditorialSource = { id: number; path: string; title: string; content: string }
type EditorialWindow = { sources: EditorialSource[]; next: number | null }
type EditorialReader = (after: number, signal?: AbortSignal) => Promise<EditorialWindow>

function editorialReader<Row extends { id: number }>(
  read: (after: number) => Promise<Row[]>,
  project: (row: Row) => EditorialSource | null | Promise<EditorialSource | null>,
): EditorialReader {
  return async (after, signal) => {
    signal?.throwIfAborted()
    const rows = await read(after)
    const sources = (await Promise.all(rows.slice(0, pageSize).map(row => {
      signal?.throwIfAborted()
      return project(row)
    }))).filter(source => source !== null)
    return { sources, next: rows.length > pageSize ? rows[pageSize - 1].id : null }
  }
}

async function editorialReaders(now: Date): Promise<Partial<Record<EditorialLinkSection, EditorialReader>>> {
  const [closed, music, cinema, membership] = await Promise.all([
    closedSectionPlugins(), isModuleEnabled('music'), isModuleEnabled('cinema'), isModuleEnabled('membership'),
  ])
  const published = { status: 'PUBLISHED', audienceGroups: '', publishedAt: { lte: now } }
  const orderBy = { id: 'asc' } as const
  const readers: Partial<Record<EditorialLinkSection, EditorialReader>> = {}
  if (music && !closed.has('music')) {
    if ((await getMusicSettings(true)).showLyrics) readers['music-lyrics'] = editorialReader(
      after => db.musicTrack.findMany({
        where: { ...published, id: { gt: after }, lyrics: { not: '' },
          album: { isNot: { audienceGroups: { not: '' } } } },
        orderBy, take: pageSize + 1, select: { id: true, slug: true, title: true, lyrics: true, access: true, albumId: true, artist: { select: { slug: true } } },
      }),
      async row => {
        const { decision, key } = await accessFor(guest, [
          { ownerType: 'track', ownerId: row.id },
          ...(row.albumId ? [{ ownerType: 'album' as const, ownerId: row.albumId }] : []),
        ])
        if (!decision.open || (!key && membership && row.access === 'MEMBERS')) return null
        return { id: row.id, path: contentPath('track', row.slug, { artist: row.artist.slug }), title: row.title, content: renderEditorialText(row.lyrics) }
      },
    )
    // The editorial description is visible even on the guest preview of a member playlist.
    readers['music-playlist-description'] = editorialReader(
      after => db.musicPlaylist.findMany({
        where: { id: { gt: after }, status: 'PUBLISHED', description: { not: '' } },
        orderBy, take: pageSize + 1, select: { id: true, slug: true, title: true, description: true },
      }),
      row => ({ id: row.id, path: '/music/playlist/' + encodeURIComponent(row.slug), title: row.title, content: renderEditorialText(row.description) }),
    )
  }
  if (cinema && !closed.has('cinema')) {
    // The episode's access gate applies to playback and download, while the published series shows its summary.
    readers['series-episode-summary'] = editorialReader(
      after => db.cinemaEpisode.findMany({
        where: { id: { gt: after }, summary: { not: '' }, season: { title: { ...published, kind: 'SERIES' } } },
        orderBy, take: pageSize + 1, select: { id: true, summary: true, season: { select: { title: { select: { slug: true, title: true } } } } },
      }),
      row => ({ id: row.id, path: contentPath('title', row.season.title.slug), title: row.season.title.title, content: renderEditorialText(row.summary) }),
    )
  }
  return readers
}

export async function readPublicEditorialMediaWindow(section: EditorialLinkSection, now: Date, after: number, signal?: AbortSignal) {
  const read = (await editorialReaders(now))[section]
  return read ? read(after, signal) : null
}

export async function* publicEditorialMediaBatches(now: Date, signal?: AbortSignal) {
  const readers = await editorialReaders(now)
  for (const section of editorialLinkSections) {
    const read = readers[section]
    if (!read) continue
    let after: number | null = 0
    while (after !== null) {
      const { sources, next }: EditorialWindow = await read(after, signal)
      if (sources.length) yield sources
      after = next
    }
  }
}
