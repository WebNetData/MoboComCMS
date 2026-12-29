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
