import { ITEM_MODULE, ITEM_TYPES, type ItemType } from '@/modules/content/domain/items'

export const SEARCH_TYPES = [...ITEM_TYPES, 'page', 'form'] as const
export type SearchType = typeof SEARCH_TYPES[number]

/** Index rebuilds use every enabled section. Public discovery supplies its closed-section set. */
export function availableSearchTypes(types: readonly ItemType[], forms: boolean, closed: ReadonlySet<string> = new Set()): SearchType[] {
  const results: SearchType[] = types.filter(type => type === 'studio'
    ? !(closed.has('games') && closed.has('software')) : !closed.has(ITEM_MODULE[type]))
  results.push('page')
  if (forms && !closed.has('forms')) results.push('form')
  return results
}
