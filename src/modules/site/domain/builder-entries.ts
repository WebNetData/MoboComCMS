import { feedIds } from './builder-feed-ids'
import { relatedMediaFor, type CurrentMedia, type RelatedMedia } from '@/modules/media/domain/builder-relations'

export const MAX_FEED_ENTRIES = 24

export function feedEntryIds(value: string) {
  return feedIds(value, MAX_FEED_ENTRIES, true)
}

export function entrySelection(value: unknown) {
  if (value === undefined || value === '') return ''
  const ids = typeof value === 'string' ? feedEntryIds(value) : []
  return ids.length ? ids.join(',') : '@missing'
}

type MediaQuery = {
  source: string
  limit: number
  related?: RelatedMedia
  selection?: { mode: 'include' | 'exclude' | 'manual'; ids: number[] }
}

/** A malformed or mismatched selection cannot silently become an automatic feed. */
export function mediaQueryOf(props: Record<string, string>, current?: { surface: string; id: number }): MediaQuery | null {
  const { entries, entryMode: mode } = props
  const source = props.source || 'music-new'
  const limit = Number(props.limit) || 6
  const query: MediaQuery = { source, limit }
  if (props.relation && props.relation !== 'all') {
    const related = relatedMediaFor(source, props.relation, current)
    if (!related) return null
    query.related = related
  }
  if (!entries) return query
  const ids = feedEntryIds(entries)
  if (!ids.length || props.entrySource !== source || !['include', 'manual', 'exclude'].includes(mode)) return null
  if (mode === 'manual') return { ...query, selection: { mode, ids } }
  return { ...query, selection: { mode: mode === 'exclude' ? 'exclude' : 'include', ids: ids.sort((a, b) => a - b) } }
}
