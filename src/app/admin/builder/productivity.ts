import { validateBuilderDoc, type BuilderDoc, type VisibilityRule } from '@/modules/site/domain/builder'
import { transferableStyle, validateAdvancedStyle, type AdvancedStyle } from '@/modules/site/domain/builder-style'
import { applyWidgetStyle, duplicateColumn, duplicateSection, duplicateWidget, getSection, patchAdvanced, patchSectionStyle, type Sel } from './state'

export const STYLE_CLIPBOARD_KEY = 'mc-builder-style'

export function selectedLayer(doc: BuilderDoc | null, sel: Sel | null) {
  if (!doc || doc.mode !== 'builder' || !sel) return null
  const section = getSection(doc, sel.sectionId)
  if (!section) return null
  if (sel.kind === 'section') return { advanced: section.adv, visibility: section.style.hideOn }
  const column = section.columns.find(item => item.id === sel.columnId)
  if (!column) return null
  if (sel.kind === 'column') return { advanced: column.adv, canDuplicate: section.columns.length < 4 }
  const widget = column.widgets.find(item => item.id === sel.widgetId)
  return widget ? { advanced: widget.adv, visibility: widget.style.hideOn } : null
}

export function readStyleClipboard(value: string | null): AdvancedStyle | undefined {
  if (!value || value.length > 20000) return
  try { return validateAdvancedStyle(JSON.parse(value)) } catch { return }
}

/** Copy advanced layout and visual choices only. The destination keeps content and visibility. */
export function pasteLayerStyle(doc: BuilderDoc, sel: Sel, value: AdvancedStyle) {
  const layer = selectedLayer(doc, sel)
  const next = transferableStyle(value, layer?.advanced)
  if (!layer || !next || JSON.stringify(validateAdvancedStyle(layer.advanced)) === JSON.stringify(next)) return doc
  return patchAdvanced(doc, sel, next)
}

export function setLayerVisibility(doc: BuilderDoc, sel: Sel, visibility: VisibilityRule) {
  const layer = selectedLayer(doc, sel)
  if (!layer || layer.visibility === undefined || layer.visibility === visibility) return doc
  if (sel.kind === 'section') return patchSectionStyle(doc, sel.sectionId, { hideOn: visibility })
  if (sel.kind === 'widget') return applyWidgetStyle(doc, sel, { hideOn: visibility })
  return doc
}

export function duplicateLayer(doc: BuilderDoc, sel: Sel): { doc: BuilderDoc; sel: Sel } | null {
  if (!selectedLayer(doc, sel)) return null
  const copied = sel.kind === 'section' ? duplicateSection(doc, sel.sectionId)
    : sel.kind === 'column' ? duplicateColumn(doc, sel.sectionId, sel.columnId)
    : duplicateWidget(doc, sel)
  if (copied.doc === doc) return null
  try {
    // Use the canonical limits before producing an undoable edit.
    validateBuilderDoc(copied.doc)
    return copied
  } catch {
    return null
  }
}

export type LayerCommand = 'copy' | 'paste' | 'duplicate'

export function layerShortcut(event: Pick<KeyboardEvent, 'altKey' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'isComposing' | 'code' | 'repeat'>): LayerCommand | null {
  if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || event.isComposing || event.repeat) return null
  if (event.code === 'KeyC') return 'copy'
  if (event.code === 'KeyV') return 'paste'
  if (event.code === 'KeyD') return 'duplicate'
  return null
}
