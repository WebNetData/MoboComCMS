/** A design stores a relationship, never a visitor or entry identifier. */
export const MEDIA_RELATIONS = ['artist', 'album', 'credit', 'director', 'actor', 'producer', 'format', 'studio', 'publisher', 'category'] as const
export type MediaRelation = typeof MEDIA_RELATIONS[number]
export type CurrentMedia = {
  surface: 'track' | 'album' | 'movie' | 'series' | 'game' | 'software' | 'studio' | 'studio-reviews' | 'celebrity'
  id: number
}
export type RelatedMedia = CurrentMedia & { relation: MediaRelation }

export function currentMediaOf(surface: string, id: number): CurrentMedia | undefined {
  if (!Number.isSafeInteger(id) || id <= 0) return
  if (surface === 'celebrity' || surface === 'track' || surface === 'album' || surface === 'movie' || surface === 'series' ||
      surface === 'game' || surface === 'software' || surface === 'studio' || surface === 'studio-reviews') return { surface, id }
}

function sourceRelations(source: string): readonly MediaRelation[] {
  switch (source) {
    case 'music-new':
    case 'music-top': return ['artist', 'album', 'credit']
    case 'music-albums': return ['artist']
    case 'cinema-movies':
    case 'cinema-series':
    case 'cinema-top':
    case 'cinema-dubbed':
    case 'cinema-vip': return ['director', 'actor', 'producer', 'format']
    case 'games-new':
    case 'games-top': return ['studio', 'publisher']
    case 'software-new':
    case 'software-top': return ['studio', 'publisher', 'category']
    default: return []
  }
}

/** A portable widget has no fixed surface. A known page only offers rules it can resolve. */
export function mediaRelationsFor(source: string, surface?: string): readonly MediaRelation[] {
  const choices = sourceRelations(source)
  switch (surface) {
    case undefined: return choices
    case 'celebrity': return choices.filter(key =>
      key === 'artist' || key === 'credit' || key === 'director' || key === 'actor' || key === 'producer')
    case 'track':
    case 'album': return source.startsWith('music-') ? choices : []
    case 'movie':
    case 'series': return source.startsWith('cinema-') ? choices : []
    case 'studio':
    case 'studio-reviews': return choices.filter(key => key === 'studio' || key === 'publisher')
    case 'game': return source.startsWith('games-') ? choices : []
    case 'software': return source.startsWith('software-') ? choices : []
    default: return []
  }
}

/** Accept only detail identities resolved by the corresponding page owner. */
export function relatedMediaFor(
  source: string, relation: string, current?: { surface: string; id: number },
): RelatedMedia | null {
  const owner = current && currentMediaOf(current.surface, current.id)
  if (!owner) return null
  const match = mediaRelationsFor(source, owner.surface).find(value => value === relation)
  return match ? { ...owner, relation: match } : null
}
