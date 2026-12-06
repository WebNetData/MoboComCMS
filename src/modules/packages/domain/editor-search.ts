import { PACKAGE_LIMITS } from './format'

/** Use textarea offsets and match literal, non-overlapping text. */
export function sourceMatches(content: string, query: string): number[] {
  if (!query) return []
  const offsets: number[] = []
  let offset = content.indexOf(query)
  while (offset !== -1) {
    offsets.push(offset)
    offset = content.indexOf(query, offset + query.length)
  }
  return offsets
}

/** Bound the resulting document before constructing it. */
export function replaceSourceMatches(content: string, query: string, replacement: string, offsets: readonly number[]) {
  if (!offsets.length || !query) return content
  if (content.length + (replacement.length - query.length) * offsets.length > PACKAGE_LIMITS.maxTextFileChars) return null
  const parts: string[] = []
  let cursor = 0
  for (const offset of offsets) {
    parts.push(content.slice(cursor, offset), replacement)
    cursor = offset + query.length
  }
  parts.push(content.slice(cursor))
  return parts.join('')
}
