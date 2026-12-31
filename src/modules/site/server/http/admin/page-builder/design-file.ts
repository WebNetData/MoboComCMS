import { isDeepStrictEqual } from 'node:util'
import { emptyDoc, validateBuilderDoc, type BuilderDoc } from '@/modules/site/domain/builder'
import { DESIGN_FORMAT, MAX_DESIGN_BYTES, designComponentWidgets, portableDesign, type DesignComponent, type DesignFragment } from '@/modules/site/domain/builder-design-file'
import { componentOverrides } from '@/modules/site/domain/components'
import { styleResolver } from '@/modules/site/domain/builder-linked-styles'
import { TRANSFER_KINDS, type TransferKind } from '@/modules/site/domain/builder-transfer'
import { builderRevision, sanitizeBuilderDoc } from '@/modules/site/server/builder'
import { getBuilderKit } from '@/modules/site/server/builder-kit'
import { componentRegistry } from '@/modules/site/server/components'
import { fileStyles, mapFileStyles, readFileStyles, type FileStyle } from './design-styles'
import { exportQueries, mapFileQueries, readFileQueries, type FileQuery } from './design-queries'

function envelope({ kind, fragment, components }: DesignFragment, styles?: FileStyle[], queries?: FileQuery[]) {
  return { format: DESIGN_FORMAT, version: queries ? 3 : styles ? 2 : 1, kind, sections: fragment.sections,
    ...(queries && { queries }),
    ...(styles && { styles }),
    ...(components?.length ? { components: components.map(({ id, package: pkg }) => ({ id, package: pkg })) } : {}) }
}

async function packageComponents(fragment: BuilderDoc) {
  const widgets = designComponentWidgets(fragment)
  if (!widgets.length) return undefined
  const registry = await componentRegistry('fa')
  const components = new Map<string, DesignComponent>()
  const invalid = new Set<string>()
  for (const { props } of widgets) {
    const id = props.componentId
    const component = registry.components.get(id)
    if (!component?.package || component.js || invalid.has(id)) continue
    // Unknown, removed or invalid overrides must never disappear into the destination defaults.
    let values: unknown
    try { values = JSON.parse(props.values || '{}') } catch { values = null }
    if (!isDeepStrictEqual(values, componentOverrides(component, values))) {
      invalid.add(id)
      components.delete(id)
      continue
    }
    components.set(id, { id, package: component.package,
      imageFields: component.fields.filter(field => field.type === 'image').map(field => field.key).sort() })
  }
  return components
}

/** Keep the installed image-field metadata beside the export, outside its public envelope. */
export async function designSnapshot(doc: BuilderDoc, kind: TransferKind) {
  const kit = await getBuilderKit(true)
  const resolved = styleResolver(kit.styles ?? [], kit.styleBreakpoints)(doc)
  const fragment = sanitizeBuilderDoc(validateBuilderDoc(resolved))
  const components = await packageComponents(fragment)
  const design = { fragment, kind, components: components && [...components.values()] }
  const queries = await exportQueries(fragment, kit.queries)
  if (queries === null || !portableDesign(design, new Set(queries?.flatMap(q => q.widgets)))) return null
  const file = envelope(design, fileStyles(doc, kit.styles ?? []), queries)
  return Buffer.byteLength(JSON.stringify(file)) <= MAX_DESIGN_BYTES ? { file, design } : null
}

export async function exportDesign(doc: BuilderDoc, kind: TransferKind) {
  return (await designSnapshot(doc, kind))?.file ?? null
}

/** A file must round-trip without fallback widgets, discarded properties or HTML repairs.
 * Compare JSON data independent of property order. Only validated sections leave this boundary. */
export async function inspectDesign(text: unknown, mappings?: unknown, queryMappings?: unknown): Promise<
  DesignFragment | { incompatible: string[] } | { changedStyles: boolean } |
  { changedQueries: boolean } | { unavailableQueries: boolean } | null
> {
  if (typeof text !== 'string' || Buffer.byteLength(text) > MAX_DESIGN_BYTES) return null
  try {
    const file = JSON.parse(text)
    if (file?.format !== DESIGN_FORMAT || ![1, 2, 3].includes(file.version) || !TRANSFER_KINDS.includes(file.kind)) return null
    const fragment = sanitizeBuilderDoc(validateBuilderDoc({ ...emptyDoc(), sections: file.sections }))
    const design: DesignFragment = { fragment, kind: file.kind, components: file.components }
    const queries = file.version === 3 ? readFileQueries(file.queries, fragment) : undefined
    if (!portableDesign(design, new Set(queries?.flatMap(q => q.widgets)))) return null
    const styles = file.version >= 2 ? readFileStyles(file.styles, fragment) : undefined
    if ((!styles && mappings !== undefined) || (!queries && queryMappings !== undefined) ||
      (queries && mappings !== undefined && queryMappings === undefined) ||
      !isDeepStrictEqual(file, JSON.parse(JSON.stringify(envelope(design, styles, queries))))) return null
    if (design.components) {
      const installed = await packageComponents(fragment)
      const unmatched = design.components.filter(item => installed?.get(item.id)?.package !== item.package)
      if (unmatched.length) return { incompatible: [...new Set(unmatched.map(item => item.package))] }
      // Only the installed registry describes field types. Never deserialize
      // the image field list from a file or infer it from the field name.
      design.components = design.components.map(item => installed!.get(item.id)!)
      design.imageSchema = builderRevision(JSON.stringify(design.components))
    }
    if (!styles && !queries) return design
    const kit = await getBuilderKit(true)
    const styled = styles ? mapFileStyles(design, styles, mappings, kit) : design
    if (!styled || 'changedStyles' in styled || !queries) return styled
    return await mapFileQueries(styled, queries, queryMappings, kit.queries)
  } catch {
    return null
  }
}
