import { KIT_COLOR_IDS, validateKit, type BuilderKit, type KitColorId } from './builder-kit'

const properties = ['headingFont', 'bodyFont', 'headingWeight', 'scale', 'radius', 'buttons'] as const
export type AppearanceKey = typeof properties[number] | KitColorId | 'styleBreakpoints' | 'intervals'
export const MAX_APPEARANCE_BYTES = 16 * 1024
const format = 'mobocom.builder.appearance'

/** Only portable brand settings. Site-local styles, queries and editor state
 * must never be serialized into the file or compared as palette changes. */
export function kitAppearance(input: unknown): BuilderKit {
  const source = input && typeof input === 'object' ? input as Record<string, unknown> : {}
  const kit = validateKit({ ...source, styles: undefined, queries: undefined })
  kit.colors.sort((a, b) => KIT_COLOR_IDS.indexOf(a.id) - KIT_COLOR_IDS.indexOf(b.id))
  return kit
}

export function exportAppearance(kit: BuilderKit) {
  return JSON.stringify({ format, version: 1, appearance: kitAppearance(kit) }, null, 2)
}

function exactKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
}

/** Reject the whole file on unexpected keys, duplicate slots or a value the
 * normal kit validator would have dropped or replaced with a default. */
export function parseAppearance(text: string): BuilderKit | null {
  if (text.length > MAX_APPEARANCE_BYTES || new TextEncoder().encode(text).length > MAX_APPEARANCE_BYTES) return null
  try {
    const input: unknown = JSON.parse(text)
    if (!exactKeys(input, ['format', 'version', 'appearance']) || input.format !== format || input.version !== 1) return null
    const data = input.appearance
    const hasLimits = !!data && typeof data === 'object' && Object.hasOwn(data, 'styleBreakpoints')
    const hasIntervals = !!data && typeof data === 'object' && Object.hasOwn(data, 'intervals')
    const keys: string[] = ['colors', ...properties]
    if (hasLimits) keys.push('styleBreakpoints')
    if (hasIntervals) keys.push('intervals')
    if (!exactKeys(data, keys) || !Array.isArray(data.colors) || data.colors.length > KIT_COLOR_IDS.length) return null
    const result = kitAppearance(data)
    if (hasIntervals && (!result.intervals || JSON.stringify(data.intervals) !== JSON.stringify(result.intervals))) return null
    if (hasLimits && (!exactKeys(data.styleBreakpoints, ['mobile', 'tablet']) || !result.styleBreakpoints ||
      data.styleBreakpoints.mobile !== result.styleBreakpoints.mobile || data.styleBreakpoints.tablet !== result.styleBreakpoints.tablet)) return null
    if (properties.some(key => data[key] !== result[key]) || data.colors.length !== result.colors.length) return null
    for (const color of data.colors) {
      if (!exactKeys(color, ['id', 'name', 'hex']) || typeof color.hex !== 'string') return null
      const slot = result.colors.find(entry => entry.id === color.id)
      if (!slot || slot.hex !== color.hex.toLowerCase() || slot.name !== color.name) return null
    }
    return result
  } catch { return null }
}

function slot(kit: BuilderKit, id: KitColorId) {
  return kit.colors.find(entry => entry.id === id)
}

export function appearanceChanges(current: BuilderKit, incoming: BuilderKit): AppearanceKey[] {
  const colors = KIT_COLOR_IDS.filter(id => {
    const a = slot(current, id), b = slot(incoming, id)
    return a?.name !== b?.name || a?.hex !== b?.hex
  })
  const changes: AppearanceKey[] = [...colors, ...properties.filter(key => current[key] !== incoming[key])]
  if (incoming.intervals && JSON.stringify(current.intervals) !== JSON.stringify(incoming.intervals)) changes.push('intervals')
  // Older exports lack this setting. They cannot reset a receiver's existing breakpoints.
  const limits = incoming.styleBreakpoints
  if (limits && (current.styleBreakpoints?.mobile !== limits.mobile || current.styleBreakpoints?.tablet !== limits.tablet)) {
    changes.push('styleBreakpoints')
  }
  return changes
}

export function applyAppearance(current: BuilderKit, incoming: BuilderKit, keys: readonly AppearanceKey[]): BuilderKit {
  const selected = new Set(keys)
  const colors = KIT_COLOR_IDS.flatMap(id => {
    const color = slot(selected.has(id) ? incoming : current, id)
    return color ? [{ ...color }] : []
  })
  const patch = Object.fromEntries(properties.filter(key => selected.has(key)).map(key => [key, incoming[key]])) as Record<string, unknown>
  if (selected.has('intervals') && incoming.intervals) patch.intervals = incoming.intervals
  if (selected.has('styleBreakpoints') && incoming.styleBreakpoints) {
    patch.styleBreakpoints = incoming.styleBreakpoints
  }
  return { ...current, ...kitAppearance({ ...current, ...patch, colors }) }
}
