import { browseSoftware, selectedSoftwareCards, type SoftwareCard } from './software'
import { db } from '@/platform/database/prisma'
import { type AlbumCard, type TrackCard, albumInclude, toAlbum, toTrack, trackInclude } from '@/modules/media/server/queries/music'
import { type TitleCard, titleInclude, toTitle } from '@/modules/media/server/queries/cinema'
import { type GameCard, toGame } from '@/modules/media/server/queries/games'
import { live, liveTrack } from '@/modules/media/server/queries/core'
import { containsLiteral } from '@/shared/text/search'
import type { RelatedMedia } from '@/modules/media/domain/builder-relations'
import { builderRelatedMediaCondition } from './builder-related-media'

export type BuilderMediaFeed =
  | { kind: 'tracks'; items: TrackCard[] }
  | { kind: 'albums'; items: AlbumCard[] }
  | { kind: 'titles'; items: TitleCard[] }
  | { kind: 'games'; items: GameCard[] }
  | { kind: 'software'; items: SoftwareCard[] }

/** Project only public sample identities. Apply exclusions before taking a page. */
export async function getBuilderMediaExamples(source: string, ids?: number[], exclude: number[] = [], query?: string, access?: 'PUBLIC') {
  const id = { ...(ids && { in: ids }), notIn: exclude }
  const options = {
    select: { id: true, slug: true, title: true } as const,
    orderBy: [{ publishedAt: 'desc' as const }, { id: 'desc' as const }],
    take: ids ? Math.min(ids.length, 200) : 40,
  }
  const search = { contains: containsLiteral(query ?? ''), mode: 'insensitive' as const }
  const match = { id, ...(query && { OR: [{ title: search }, { slug: search }] }) }
  const where = { ...match, ...live(), ...(access && { access }) }
  const music = { ...options, select: { ...options.select, artist: { select: { slug: true } } } } as const
  if (source === 'music-new') return db.musicTrack.findMany({ ...music, where: { ...match, ...liveTrack() } })
  if (source === 'music-albums') return db.musicAlbum.findMany({ ...music, where })
  if (source === 'cinema-movies' || source === 'cinema-series') return db.cinemaTitle.findMany({
    ...options, where: { ...where, kind: source === 'cinema-series' ? 'SERIES' : 'MOVIE' },
  })
  if (source === 'games-new') return db.gameTitle.findMany({ ...options, where })
  if (source === 'software-new') return db.softwareTitle.findMany({ ...options, where })
  return []
}

export async function getBuilderMediaExample(source: string, id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) return null
  return (await getBuilderMediaExamples(source, [id]))[0] ?? null
}

function cinemaSourceWhere(source: string) {
  return {
    ...live(),
    ...(source === 'cinema-movies' && { kind: 'MOVIE' }),
    ...(source === 'cinema-series' && { kind: 'SERIES' }),
    ...(source === 'cinema-dubbed' && { dubbed: true }),
    ...(source === 'cinema-vip' && { access: 'MEMBERS' }),
    ...(source === 'cinema-top' && { imdbRating: { not: null } }),
  }
}

function gamesSourceWhere(source: string) {
  return { ...live(), ...(source === 'games-top' && { score: { not: null } }) }
}

/** Search choices as a guest, independent of the editor's audience access. */
export async function getBuilderMediaChoices(source: string, filter: { ids?: number[]; after?: number; query?: string; take: number }) {
  const { ids, after, query, take } = filter
  const q = query?.trim()
  const search = { contains: containsLiteral(q ?? ''), mode: 'insensitive' as const }
  const where = {
    id: { ...(ids && { in: ids }), ...(after !== undefined && { lt: after }) },
    ...(q && { OR: [{ title: search }, { titleEn: search }, { slug: search }] }),
  }
  const options = { select: { id: true, title: true, titleEn: true }, orderBy: { id: 'desc' }, take } as const
  switch (source) {
    case 'music-new':
    case 'music-top': return db.musicTrack.findMany({ ...options, where: { ...liveTrack(), ...where } })
    case 'music-albums': return db.musicAlbum.findMany({ ...options, where: { ...live(), ...where } })
    case 'cinema-movies':
    case 'cinema-series':
    case 'cinema-dubbed':
    case 'cinema-vip':
    case 'cinema-top': return db.cinemaTitle.findMany({ ...options, where: { ...cinemaSourceWhere(source), ...where } })
    case 'games-new':
    case 'games-top': return db.gameTitle.findMany({ ...options, where: { ...gamesSourceWhere(source), ...where } })
    case 'software-new':
    case 'software-top': return db.softwareTitle.findMany({ ...options, where: { ...live(), ...where } })
    default: return []
  }
}

type MediaSelection = { ids: number[]; mode: 'include' | 'exclude' | 'manual' }

/** Data for the page-builder `media` widget. */
export async function getBuilderMedia(source: string, limit: number, selection?: MediaSelection, related?: RelatedMedia): Promise<BuilderMediaFeed> {
  const cap = Math.max(1, Math.min(16, Math.round(limit) || 6))
  const manual = selection?.mode === 'manual' ? selection.ids : undefined
  const take = manual ? manual.length : cap
  const id = selection?.mode === 'exclude' ? (selection.ids.length ? { notIn: selection.ids } : undefined)
    : selection && { in: selection.ids }
  function ordered<Row extends { id: number }>(rows: Row[]): Row[] {
    if (!manual) return rows
    const byId = new Map(rows.map(row => [row.id, row]))
    return manual.flatMap(value => {
      const row = byId.get(value)
      return row ? [row] : []
    }).slice(0, cap)
  }
  try {
    const condition = related ? await builderRelatedMediaCondition(source, related) : null
    if (related !== undefined && !condition) return { kind: 'tracks', items: [] }
    const selected = {
      ...condition?.where,
      ...(id || condition?.exclude ? { id: { ...id, ...(condition?.exclude && { not: condition.exclude }) } } : {}),
    }
    switch (source) {
      case 'music-new':
      case 'music-top':
        return { kind: 'tracks', items: ordered(await db.musicTrack.findMany({ where: { ...liveTrack(), ...selected, ...(condition && 'trackFilter' in condition && condition.trackFilter) }, include: trackInclude, orderBy: source === 'music-top' ? [{ plays: 'desc' }, { publishedAt: 'desc' }] : { publishedAt: 'desc' }, take })).map(toTrack) }
      case 'music-albums':
        return { kind: 'albums', items: ordered(await db.musicAlbum.findMany({ where: { ...live(), ...selected }, include: albumInclude, orderBy: [{ featured: 'desc' }, { publishedAt: 'desc' }], take })).map(toAlbum) }
      case 'cinema-movies':
      case 'cinema-series':
      case 'cinema-top':
      case 'cinema-dubbed':
      case 'cinema-vip':
        return { kind: 'titles', items: ordered(await db.cinemaTitle.findMany({ where: { ...cinemaSourceWhere(source), ...selected }, include: titleInclude, orderBy: source === 'cinema-top' ? { imdbRating: 'desc' } : { publishedAt: 'desc' }, take })).map(toTitle) }
      case 'games-new':
      case 'games-top':
        return { kind: 'games', items: ordered(await db.gameTitle.findMany({ where: { ...gamesSourceWhere(source), ...selected }, orderBy: source === 'games-top' ? { score: 'desc' } : { publishedAt: 'desc' }, take })).map(toGame) }
      case 'software-new':
      case 'software-top': {
        const sort = source === 'software-top' ? 'popular' : ''
        if (id || condition) {
          // Studio pages show public works even when a manager can see private catalog entries.
          const studio = related?.surface === 'studio' || related?.surface === 'studio-reviews'
          return { kind: 'software', items: ordered(await selectedSoftwareCards(sort, selected, take, studio ? 'public' : 'viewer')) }
        }
        return { kind: 'software', items: (await browseSoftware({ sort, page: 1 })).items.slice(0, take) }
      }
      default:
        return { kind: 'tracks', items: [] }
    }
  } catch {
    return { kind: 'tracks', items: [] }
  }
}
