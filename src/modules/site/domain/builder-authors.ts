import { feedIds, feedSelection } from './builder-feed-ids'

export const MAX_FEED_AUTHORS = 5

export function feedAuthorIds(value: string) {
  return feedIds(value, MAX_FEED_AUTHORS)
}

export function authorSelection(value: unknown) {
  return feedSelection(value, MAX_FEED_AUTHORS)
}
