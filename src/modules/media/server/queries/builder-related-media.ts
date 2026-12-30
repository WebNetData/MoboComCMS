import { db } from '@/platform/database/prisma'
import { relatedMediaFor, type RelatedMedia } from '@/modules/media/domain/builder-relations'
import { live, liveTrack } from './core'
import { studioSources } from '@/modules/studios/server/visibility'
import { profileSources } from '@/modules/celebrities/server/visibility'

const cinemaRole = { actor: 'CAST', director: 'DIRECTOR', producer: 'PRODUCER' } as const

// Keep MusicCredit filters separate from CinemaCredit, even when both use a field named credits.
function creditedArtist(artist: { id: number } | { celebrity: { is: { id: number } } }, exclude?: number) {
  return { where: {}, trackFilter: { credits: { some: { artist: { is: { ...artist, mergedIntoId: null } } } } }, exclude }
}

/** Derive comparisons from the public owner row. A missing comparison must not widen the feed. */
export async function builderRelatedMediaCondition(source: string, input: RelatedMedia) {
  const context = relatedMediaFor(source, input.relation, input)
  if (!context) return null
  const { surface, relation, id } = context
  switch (surface) {
    case 'celebrity': {
      const open = await profileSources()
      const person = { celebrity: { is: { id } }, mergedIntoId: null }
      if (relation === 'artist') return open.music ? { where: { artist: { is: person } }, exclude: undefined } : null
      if (relation === 'credit') return open.music ? creditedArtist(person) : null
      if (!open.cinema || (relation !== 'actor' && relation !== 'director' && relation !== 'producer')) return null
      return { where: { credits: { some: { role: cinemaRole[relation], person: { is: person } } } }, exclude: undefined }
    }
    case 'track': {
      const byAlbum = relation === 'album'
      const track = await db.musicTrack.findFirst({
        where: { ...liveTrack(), id, ...(byAlbum && { album: { is: live() } }) },
        select: { artistId: true, albumId: true },
      })
      if (!track) return null
      if (relation === 'credit') return creditedArtist({ id: track.artistId }, id)
      const where = byAlbum ? track.albumId && { albumId: track.albumId } : { artistId: track.artistId }
      return where ? { where, exclude: source === 'music-albums' ? undefined : id } : null
    }
    case 'album': {
      const album = await db.musicAlbum.findFirst({ where: { ...live(), id }, select: { artistId: true } })
      if (!album) return null
      if (relation === 'credit') return creditedArtist({ id: album.artistId })
      return {
        where: relation === 'album' ? { albumId: id } : { artistId: album.artistId },
        exclude: source === 'music-albums' ? id : undefined,
      }
    }
    case 'movie':
    case 'series': {
      const where = { ...live(), id, kind: surface === 'movie' ? 'MOVIE' : 'SERIES' }
      if (relation === 'format') {
        const title = await db.cinemaTitle.findFirst({ where, select: { formatId: true } })
        return title?.formatId ? { where: { formatId: title.formatId }, exclude: id } : null
      }
      if (relation !== 'actor' && relation !== 'director' && relation !== 'producer') return null
      const role = cinemaRole[relation]
      // Join through the same active person in the same role without materializing the cast list.
      const person = { mergedIntoId: null, credits: { some: { role, title: { is: where } } } }
      return { where: { credits: { some: { role, person: { is: person } } } }, exclude: id }
    }
    case 'studio':
    case 'studio-reviews': {
      const open = await studioSources(surface === 'studio-reviews')
      if (!(source.startsWith('games-') ? open.games : open.software)) return null
      // A studio id and a title id may coincide. Never exclude a title by its owner's id.
      return { where: relation === 'publisher' ? { publisherStudioId: id } : { developerStudioId: id }, exclude: undefined }
    }
    case 'game': {
      const game = await db.gameTitle.findFirst({ where: { ...live(), id }, select: { developerStudioId: true, publisherStudioId: true } })
      if (relation === 'publisher') return game?.publisherStudioId ? { where: { publisherStudioId: game.publisherStudioId }, exclude: id } : null
      return game?.developerStudioId ? { where: { developerStudioId: game.developerStudioId }, exclude: id } : null
    }
    case 'software': {
      const software = await db.softwareTitle.findFirst({ where: { ...live(), id }, select: { developerStudioId: true, publisherStudioId: true, category: true } })
      if (relation === 'publisher') return software?.publisherStudioId ? { where: { publisherStudioId: software.publisherStudioId }, exclude: id } : null
      if (relation === 'category') return software?.category.trim() ? { where: { category: software.category }, exclude: id } : null
      return software?.developerStudioId ? { where: { developerStudioId: software.developerStudioId }, exclude: id } : null
    }
  }
}
