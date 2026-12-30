/** A design stores a relationship, never a visitor or entry identifier. */
export const MEDIA_RELATIONS = ['artist', 'album', 'director', 'format', 'studio', 'publisher', 'category'] as const
export type MediaRelation = typeof MEDIA_RELATIONS[number]
export type CurrentMedia = {
  surface: 'track' | 'album' | 'movie' | 'series' | 'game' | 'software' | 'studio' | 'studio-reviews'
  id: number
}
export type RelatedMedia = CurrentMedia & { relation: MediaRelation }

export function currentMediaOf(surface: string, id: number): CurrentMedia | undefined {
  if (!Number.isSafeInteger(id) || id <= 0) return
  if (surface === 'track' || surface === 'album' || surface === 'movie' || surface === 'series' ||
      surface === 'game' || surface === 'software' || surface === 'studio' || surface === 'studio-reviews') return { surface, id }
}

export function mediaRelationsFor(source: string): readonly MediaRelation[] {
  switch (source) {
    case 'music-new':
    case 'music-top': return ['artist', 'album']
    case 'music-albums': return ['artist']
    case 'cinema-movies':
    case 'cinema-series':
    case 'cinema-top':
    case 'cinema-dubbed':
    case 'cinema-vip': return ['director', 'format']
    case 'games-new':
    case 'games-top': return ['studio', 'publisher']
    case 'software-new':
    case 'software-top': return ['studio', 'publisher', 'category']
    default: return []
  }
}

/** Accept only detail identities resolved by the corresponding page owner. */
export function relatedMediaFor(
  source: string, relation: string, current?: { surface: string; id: number },
): RelatedMedia | null {
  const match = mediaRelationsFor(source).find(value => value === relation)
  if (!match || !current || !Number.isSafeInteger(current.id) || current.id <= 0) return null
  const { surface, id } = current
  switch (surface) {
    case 'track':
    case 'album':
      return source.startsWith('music-') ? { relation: match, surface, id } : null
    case 'movie':
    case 'series':
      return source.startsWith('cinema-') ? { relation: match, surface, id } : null
    case 'studio':
    case 'studio-reviews':
      return match === 'studio' || match === 'publisher' ? { relation: match, surface, id } : null
    case 'game':
      return source.startsWith('games-') ? { relation: match, surface, id } : null
    case 'software':
      return source.startsWith('software-') ? { relation: match, surface, id } : null
    default: return null
  }
}
