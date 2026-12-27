/** Ordered content from older documents may have duplicate values and no item IDs.
 * Number only identical siblings so moving another item leaves these keys stable. */
export function keyedItems<T>(items: readonly T[], identify: (item: T) => unknown = item => item) {
  const counts = new Map<string, number>()
  return items.map(value => {
    const identity = JSON.stringify(identify(value))
    const occurrence = counts.get(identity) ?? 0
    counts.set(identity, occurrence + 1)
    return { value, key: occurrence + ':' + identity }
  })
}
