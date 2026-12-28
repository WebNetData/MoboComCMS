import { BUILDER_PAGE_ID, defaultSectionStyle, emptyDoc, isSlotWidget, type BuilderColumn, type BuilderDoc, type BuilderWidget } from './builder'
import { compactContainers, containerChain } from './builder-layout'

export const TRANSFER_KINDS = ['design', 'section', 'column', 'group', 'widget'] as const
export type TransferKind = typeof TRANSFER_KINDS[number]
/** Group selection uses a member's global ID. Group identifiers are local to a single column. */
export type TransferSelection = { kind: TransferKind; id: string }
export type LayerReference = { sourceId: string; selection: TransferSelection; tag: string }

export function readSelection(input: unknown): TransferSelection | null {
  if (!input || typeof input !== 'object') return null
  const { kind, id } = input as TransferSelection
  if (!TRANSFER_KINDS.includes(kind) || typeof id !== 'string') return null
  if (kind === 'design' ? id !== '' : !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) return null
  return { kind, id }
}

export function readReference(input: unknown): LayerReference | null {
  if (!input || typeof input !== 'object') return null
  const ref = input as LayerReference
  const selection = readSelection(ref.selection)
  if (!selection || typeof ref.sourceId !== 'string' || !BUILDER_PAGE_ID.test(ref.sourceId)
      || typeof ref.tag !== 'string' || !/^[a-f0-9]{64}$/.test(ref.tag)) return null
  return { sourceId: ref.sourceId, selection, tag: ref.tag }
}

export function portableWidget(widget: BuilderWidget, target: string) {
  const { type, props } = widget
  if (isSlotWidget(type) || type === 'dashboard-part') return false
  if (type === 'site-header' || type === 'site-footer') return /^tpl-(header|footer)-/.test(target)
  return type !== 'html' || props.advanced !== '1'
}

function groupPart(column: BuilderColumn, root: string): BuilderColumn {
  const groups = column.containers || []
  const widgets = column.widgets.filter(w => containerChain(groups, w.containerId).some(g => g.id === root))
  const containers = groups.map(group => group.id === root ? { ...group, parentId: undefined } : group)
  return compactContainers({ id: column.id, width: 100, containers, widgets })
}

/** Only the selected visual subtree travels. Code, page chrome and unrelated parent styles stay put. */
export function transferFragment(doc: BuilderDoc, { kind, id }: TransferSelection): BuilderDoc | null {
  if (doc.mode !== 'builder' || !doc.sections.length) return null
  if (kind === 'design') return { ...emptyDoc(), sections: doc.sections }
  for (const section of doc.sections) {
    if (kind === 'section' && id === section.id) return { ...emptyDoc(), sections: [section] }
    for (const column of section.columns) {
      let part: BuilderColumn
      if (kind === 'column' && column.id === id) part = column
      else if (kind === 'widget' || kind === 'group') {
        const widget = column.widgets.find(item => item.id === id)
        if (!widget) continue
        if (kind === 'group') {
          if (!widget.containerId) return null
          part = groupPart(column, widget.containerId)
        } else part = { id: column.id, width: 100, widgets: [{ ...widget, containerId: undefined }] }
      } else continue
      return { ...emptyDoc(), sections: [{ id: section.id, anchor: '', style: defaultSectionStyle(), columns: [part] }] }
    }
  }
  return null
}
