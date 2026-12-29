import { feedIds, feedSelection } from './builder-feed-ids'

export const MAX_FEED_TAGS = 8

export function feedTagIds(value: string) {
  return feedIds(value, MAX_FEED_TAGS)
}

export function tagSelection(value: unknown) {
  return feedSelection(value, MAX_FEED_TAGS)
}
