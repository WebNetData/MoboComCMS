export const MAX_FEED_AUTHORS = 5

/** Admin-owned query settings only. No user identity comes from grid URLs. */
export function feedAuthorIds(value: string): number[] {
  if (value.length > MAX_FEED_AUTHORS * 11 - 1) return []
  const parts = value.split(',')
  if (parts.length > MAX_FEED_AUTHORS || parts.some(id => !/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647)) return []
  return [...new Set(parts.map(Number))].sort((a, b) => a - b)
}

export function authorSelection(value: unknown) {
  if (value === undefined || value === '') return ''
  if (value === '@current') return value
  const ids = typeof value === 'string' ? feedAuthorIds(value) : []
  return ids.length ? ids.join(',') : '@missing'
}
