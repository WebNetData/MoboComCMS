import { isDeepStrictEqual } from 'node:util'
import { emptyDoc, validateBuilderDoc, type BuilderDoc } from '@/modules/site/domain/builder'
import { DESIGN_FORMAT, MAX_DESIGN_BYTES, portableDesign, type DesignFragment } from '@/modules/site/domain/builder-design-file'
import { styleResolver } from '@/modules/site/domain/builder-linked-styles'
import { TRANSFER_KINDS, type TransferKind } from '@/modules/site/domain/builder-transfer'
import { sanitizeBuilderDoc } from '@/modules/site/server/builder'
import { getBuilderKit } from '@/modules/site/server/builder-kit'

function envelope({ kind, fragment }: DesignFragment) {
  return { format: DESIGN_FORMAT, version: 1, kind, sections: fragment.sections }
}

export async function exportDesign(doc: BuilderDoc, kind: TransferKind) {
  const kit = await getBuilderKit(true)
  const resolved = styleResolver(kit.styles ?? [], kit.styleBreakpoints)(doc)
  const fragment = sanitizeBuilderDoc(validateBuilderDoc(resolved))
  const design = { fragment, kind }
  if (!portableDesign(design)) return null
  const file = envelope(design)
  return Buffer.byteLength(JSON.stringify(file)) <= MAX_DESIGN_BYTES ? file : null
}

/** A file must round-trip without fallback widgets, discarded properties or HTML repairs.
 * Compare JSON data independent of property order. Only validated sections leave this boundary. */
export function inspectDesign(text: unknown): DesignFragment | null {
  if (typeof text !== 'string' || Buffer.byteLength(text) > MAX_DESIGN_BYTES) return null
  try {
    const file = JSON.parse(text)
    if (file?.format !== DESIGN_FORMAT || file.version !== 1 || !TRANSFER_KINDS.includes(file.kind)) return null
    const fragment = sanitizeBuilderDoc(validateBuilderDoc({ ...emptyDoc(), sections: file.sections }))
    const design = { fragment, kind: file.kind as TransferKind }
    if (!portableDesign(design) || !isDeepStrictEqual(file, JSON.parse(JSON.stringify(envelope(design))))) return null
    return design
  } catch {
    return null
  }
}
