import type { BuilderDoc } from './builder'
import { viewportLimits, type ViewportLimits } from './grid-breakpoints'
import { SHARED_GROUPS as groups, LINKED_STYLE_ID, validateAdvancedStyle, type AdvancedStyle } from './builder-style'

export const STYLE_LIMIT = 48
export type LinkedStyle = {
  id: string
  name: string
  version: number
  values: AdvancedStyle
  archived?: boolean
}
const square = (n: number) => ({ t: n, r: n, b: n, l: n })
export const STARTER_STYLES: LinkedStyle[] = [
  { id: 'preset_card', name: 'کارت نرم', version: 1, values: { radius: square(18), padding: square(24), paddingM: square(16), shadow: 'md' } },
  { id: 'preset_title', name: 'تیتر واکنش‌گرا', version: 1, values: { fontWeight: 800, fontSize: 44, fontSizeT: 36, fontSizeM: 28, lineHeight: 140 } },
  { id: 'preset_panel', name: 'قاب ظریف', version: 1, values: { radius: square(12), padding: square(16), borderWidth: 1, borderStyle: 'solid', borderColor: '#838b9c66' } },
]

/** Only the listed visual fields can propagate. No CSS, classes, visibility, layout order or nested references. */
export function sharedValues(input: unknown): AdvancedStyle | undefined {
  const values = validateAdvancedStyle(input)
  if (!values) return
  const allowed = groups.flat().filter(key => values[key] !== undefined)
  if (allowed.length) return Object.fromEntries(allowed.map(key => [key, values[key]]))
}

export function styleName(name: unknown) {
  return typeof name === 'string' ? name.replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 60) : ''
}

export function readStyle(input: unknown): LinkedStyle | undefined {
  if (!input || typeof input !== 'object') return
  const { id, name, version, values, archived } = input as Record<string, unknown>
  const label = styleName(name)
  if (typeof id !== 'string' || !id.startsWith('ls_') || !LINKED_STYLE_ID.test(id) || !label ||
      typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1) return
  const style = sharedValues(values)
  if (style) return { id, name: label, version, values: style, ...(archived === true && { archived: true }) }
}

export function readLinkedStyles(input: unknown) {
  const byId = new Map<string, LinkedStyle>()
  if (Array.isArray(input)) for (const raw of input.slice(0, STYLE_LIMIT)) {
    const item = readStyle(raw)
    if (item && !byId.has(item.id)) byId.set(item.id, item)
  }
  return [...byId.values()]
}

export function detachStyle(local: AdvancedStyle, source?: LinkedStyle) {
  const values = { ...source?.values }
  for (const keys of groups) {
    if (local.styleOff?.includes(keys[0]) || keys.some(key => local[key] !== undefined)) for (const key of keys) delete values[key]
  }
  return validateAdvancedStyle({ ...values, ...local, linkedStyle: undefined })
}

/** Preserve differing local values when linking. Equal values should follow future shared edits. */
export function linkStyle(local: AdvancedStyle | undefined, source: LinkedStyle, reset = false) {
  const next = { ...local, linkedStyle: source.id }
  if (reset) delete next.styleOff
  for (const keys of groups) {
    if (reset || keys.every(key => JSON.stringify(next[key]) === JSON.stringify(source.values[key]))) {
      for (const key of keys) delete next[key]
    }
  }
  return validateAdvancedStyle(next)
}

/** Read the resolved controls, but only persist what the editor touched.
 * Clearing an inherited value must remain different from following it. */
export function patchLinkedStyle(local: AdvancedStyle | undefined, source: LinkedStyle | undefined, patch: Partial<AdvancedStyle>) {
  if (!local?.linkedStyle || !source) return validateAdvancedStyle({ ...local, ...patch })
  const effective = validateAdvancedStyle({ ...detachStyle(local, source), ...patch })
  const next: AdvancedStyle = { ...local, ...patch }
  const off = new Set(local.styleOff)
  for (const keys of groups) {
    if (!keys.some(key => Object.hasOwn(patch, key))) continue
    for (const key of keys) delete next[key]
    off.delete(keys[0])
    if (keys.every(key => JSON.stringify(effective?.[key]) === JSON.stringify(source.values[key]))) continue
    if (effective?.[keys[0]] === undefined) off.add(keys[0])
    else for (const key of keys) {
      if (effective[key] !== undefined) Object.assign(next, { [key]: effective[key] })
    }
  }
  return validateAdvancedStyle({ ...next, styleOff: [...off] })
}

export function styleResolver(styles: LinkedStyle[], kitLimits?: ViewportLimits) {
  const limits = viewportLimits(kitLimits)
  const byId = new Map([...STARTER_STYLES, ...styles].map(style => [style.id, style]))
  const linked = (element: { adv?: AdvancedStyle }) => !!(element.adv?.linkedStyle || element.adv?.kitBreakpoints)
  function apply<T extends { adv?: AdvancedStyle }>(element: T) {
    if (!linked(element)) return element
    const adv = element.adv?.linkedStyle ? detachStyle(element.adv, byId.get(element.adv.linkedStyle)) : element.adv
    if (!adv?.kitBreakpoints) return { ...element, adv }
    const resolved = { ...adv }
    delete resolved.kitBreakpoints
    if (limits) resolved.styleBreakpoints = limits
    else delete resolved.styleBreakpoints
    return { ...element, adv: Object.keys(resolved).length ? resolved : undefined }
  }
  return (doc: BuilderDoc): BuilderDoc => {
    if (!doc.sections.some(s => linked(s) || s.columns.some(c => linked(c) || c.widgets.some(linked)))) return doc
    return { ...doc, sections: doc.sections.map(section => ({
      ...apply(section), columns: section.columns.map(column => ({ ...apply(column), widgets: column.widgets.map(apply) })),
    })) }
  }
}
