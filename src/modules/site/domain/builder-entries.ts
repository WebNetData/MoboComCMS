import { feedIds } from './builder-feed-ids'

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
  selection?: { mode: 'include' | 'exclude' | 'manual'; ids: number[] }
}

/** A malformed or mismatched selection cannot silently become an automatic feed. */
export function mediaQueryOf(props: Record<string, string>): MediaQuery | null {
  const { entries, entryMode: mode } = props
  const source = props.source || 'music-new'
  const limit = Number(props.limit) || 6
  if (!entries) return { source, limit }
  const ids = feedEntryIds(entries)
  if (!ids.length || props.entrySource !== source || !['include', 'manual', 'exclude'].includes(mode)) return null
  if (mode === 'manual') return { source, limit, selection: { mode, ids } }
  return { source, limit, selection: { mode: mode === 'exclude' ? 'exclude' : 'include', ids: ids.sort((a, b) => a - b) } }
}
