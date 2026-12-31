import { sharedValues, STARTER_STYLES, STYLE_LIMIT, styleName, type LinkedStyle } from './builder-linked-styles'
import type { AdvancedStyle } from './builder-style'

/** One leaf and its ancestors, from the root down. No source registry IDs,
 * revision history or flattened copies of inherited values cross sites. */
export type StyleFile = {
  format: 'mobocom-style'
  version: 1
  chain: { name: string; values: AdvancedStyle }[]
}

export const STYLE_FILE_MAX_BYTES = 65536
const validName = (name: unknown): name is string => typeof name === 'string' && !!name && styleName(name) === name
  && !/[\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(name)
const key = (name: string) => name.normalize('NFKC').toLowerCase()

export function styleListVersion(styles: LinkedStyle[]) {
  return JSON.stringify(styles.map(({ id, version }) => [id, version]))
}

export function styleFileProblem(file: StyleFile, styles: LinkedStyle[]) {
  if (file.chain.length + styles.length > STYLE_LIMIT) return 'capacity'
  const names = new Set([...STARTER_STYLES, ...styles].map(style => key(style.name)))
  for (const item of file.chain) {
    if (!validName(item.name)) return 'name'
    if (names.has(key(item.name))) return 'duplicate'
    names.add(key(item.name))
  }
  return null
}

// Compare the JSON value against the canonical allowlist, including nested
// colours and spacing. Object key order is immaterial in a portable file.
function sameValues(raw: unknown, clean: unknown): boolean {
  if (raw === clean) return true
  if (!raw || !clean || typeof raw !== 'object' || typeof clean !== 'object' || Array.isArray(raw) !== Array.isArray(clean)) return false
  const fields = Object.entries(clean)
  return fields.length === Object.keys(raw).length && fields.every(([name, value]) =>
    Object.hasOwn(raw, name) && sameValues((raw as Record<string, unknown>)[name], value))
}

export function parseStyleFile(text: string): StyleFile | null {
  if (typeof text !== 'string' || text.length > STYLE_FILE_MAX_BYTES || new TextEncoder().encode(text).length > STYLE_FILE_MAX_BYTES) return null
  try {
    const data = JSON.parse(text)
    if (data?.format !== 'mobocom-style' || data.version !== 1 || Object.keys(data).length !== 3
      || !Array.isArray(data.chain) || !data.chain.length || data.chain.length > STYLE_LIMIT) return null
    const chain: StyleFile['chain'] = []
    for (const row of data.chain) {
      if (!validName(row?.name) || Object.keys(row).length !== 2) return null
      const values = sharedValues(row.values)
      if ((!values && !chain.length) || !sameValues(row.values, values ?? {})) return null
      chain.push({ name: row.name, values: values ?? {} })
    }
    return { format: 'mobocom-style', version: 1, chain }
  } catch { return null }
}

export function exportStyleFile(styles: LinkedStyle[], id: string): StyleFile | null {
  const byId = new Map(styles.map(style => [style.id, style]))
  const seen = new Set<string>()
  const chain: StyleFile['chain'] = []
  let current: string | undefined = id
  while (current) {
    const style = byId.get(current)
    if (!style || style.archived || seen.has(current) || !style.ownValues) return null
    seen.add(current)
    chain.unshift({ name: style.name, values: style.ownValues })
    current = style.parentId
  }
  return parseStyleFile(JSON.stringify({ format: 'mobocom-style', version: 1, chain }))
}
