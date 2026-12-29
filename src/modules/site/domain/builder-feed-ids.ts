/** Admin-owned query settings only. No user identity comes from grid URLs. */
export function feedIds(value: string, limit: number): number[] {
  if (value.length > limit * 11 - 1) return []
  const parts = value.split(',')
  if (parts.length > limit || parts.some(id => !/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647)) return []
  return [...new Set(parts.map(Number))].sort((a, b) => a - b)
}

export function feedSelection(value: unknown, limit: number) {
  if (value === undefined || value === '') return ''
  if (value === '@current') return value
  const ids = typeof value === 'string' ? feedIds(value, limit) : []
  return ids.length ? ids.join(',') : '@missing'
}
