import type { BuilderDoc } from '@/modules/site/domain/builder'
import type { DesignFragment, DesignStyleMapping } from '@/modules/site/domain/builder-design-file'
import { STARTER_STYLES, STYLE_LIMIT, styleName, type LinkedStyle } from '@/modules/site/domain/builder-linked-styles'
import { SHARED_GROUPS, validateAdvancedStyle, type AdvancedStyle, type SharedField } from '@/modules/site/domain/builder-style'
import { builderRevision } from '@/modules/site/server/builder'
import type { BuilderKit } from '@/modules/site/domain/builder-kit'

type Layer = { id: string; adv?: AdvancedStyle }
type StyleLayer = { id: string; inherited: SharedField[]; off: SharedField[] }
export type FileStyle = { name: string; layers: StyleLayer[] }

function layers(doc: BuilderDoc): Layer[] {
  return doc.sections.flatMap(section => [section, ...section.columns.flatMap(column => [column, ...column.widgets])])
}

// The exported sections are ordinary detached snapshots. Record only which
// visual groups may be replaced, never source registry IDs or unrelated styles.
export function fileStyles(doc: BuilderDoc, styles: LinkedStyle[]) {
  const sources = new Map([...STARTER_STYLES, ...styles].map(style => [style.id, style]))
  const used = new Map<string, FileStyle>()
  for (const { id, adv } of layers(doc)) {
    if (!adv?.linkedStyle) continue
    const source = sources.get(adv.linkedStyle)
    if (!source) continue
    const style = used.get(source.id) ?? { name: source.name, layers: [] as StyleLayer[] }
    const off = adv.styleOff ?? []
    const inherited = SHARED_GROUPS.filter(keys => !off.includes(keys[0])
      && !keys.some(key => adv[key] !== undefined)
      && keys.some(key => source.values[key] !== undefined)).map(keys => keys[0])
    style.layers.push({ id, inherited, off })
    used.set(source.id, style)
  }
  return used.size ? [...used.values()] : undefined
}

function fields(input: unknown): input is SharedField[] {
  return Array.isArray(input) && input.length <= SHARED_GROUPS.length
    && new Set(input).size === input.length && input.every(key => SHARED_GROUPS.some(group => group[0] === key))
}

// The caller checks the reconstructed envelope for unknown properties.
export function readFileStyles(raw: unknown, doc: BuilderDoc): FileStyle[] | undefined {
  if (!Array.isArray(raw) || !raw.length || raw.length > STYLE_LIMIT + STARTER_STYLES.length) return
  const available = new Map(layers(doc).map(layer => [layer.id, layer]))
  const result: FileStyle[] = []
  for (const item of raw) {
    const name = styleName(item?.name)
    if (!name || !Array.isArray(item.layers) || !item.layers.length || item.layers.length > available.size) return
    const refs: StyleLayer[] = []
    for (const ref of item.layers) {
      const layer = available.get(ref?.id)
      if (!layer || !fields(ref.inherited) || !fields(ref.off)) return
      for (const keys of SHARED_GROUPS) {
        if (ref.inherited.includes(keys[0]) && (ref.off.includes(keys[0]) ||
          !keys.some(key => layer.adv?.[key] !== undefined))) return
      }
      available.delete(layer.id)
      refs.push({ id: layer.id, inherited: ref.inherited, off: ref.off })
    }
    result.push({ name, layers: refs })
  }
  return result
}

export function validMappings(raw: unknown, count: number): raw is DesignStyleMapping[] {
  if (!Array.isArray(raw) || !raw.length || raw.length > count) return false
  const seen = new Set<number>()
  for (const item of raw) {
    if (!Number.isInteger(item?.source) || item.source < 0 || item.source >= count || seen.has(item.source)
      || typeof item.target !== 'string' || typeof item.revision !== 'string' || Object.keys(item).length !== 3) return false
    seen.add(item.source)
  }
  return true
}

/** Re-read the destination at insertion. A change to an inherited value can
 * affect the result without advancing the child style's version. */
export function mapFileStyles(design: DesignFragment, styles: FileStyle[], mappings: unknown, kit: BuilderKit) {
  if (mappings !== undefined && !validMappings(mappings, styles.length)) return null
  const styleTargets = [...STARTER_STYLES, ...(kit.styles ?? [])].filter(style => !style.archived)
    .map(({ id, name, version, values }) => ({ id, name, revision: builderRevision(JSON.stringify([id, name, version, values])) }))
  if (mappings === undefined) return {
    ...design, styleSources: styles.map(({ name, layers }) => ({ name, count: layers.length, firstLayer: layers[0].id })), styleTargets,
  }
  const elements = new Map(layers(design.fragment).map(layer => [layer.id, layer]))
  for (const { source, target, revision } of mappings) {
    if (!styleTargets.some(style => style.id === target && style.revision === revision)) return { changedStyles: true }
    for (const { id, inherited, off } of styles[source].layers) {
      const layer = elements.get(id)
      if (!layer) return null
      const local = { ...layer.adv, linkedStyle: target, styleOff: off }
      for (const keys of SHARED_GROUPS) {
        if (inherited.includes(keys[0])) for (const key of keys) delete local[key]
      }
      layer.adv = validateAdvancedStyle(local)
      if (layer.adv?.linkedStyle !== target) return null
    }
  }
  return design
}
