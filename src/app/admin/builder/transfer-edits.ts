import { cloneSections, validateBuilderDoc, type BuilderColumn, type BuilderDoc, type BuilderSection } from '@/modules/site/domain/builder'
import { compactContainers } from '@/modules/site/domain/builder-layout'
import { portableWidget, type TransferKind } from '@/modules/site/domain/builder-transfer'
import { getSection, patchColumn, patchSection, type Sel } from './state'

type Result = { doc: BuilderDoc; sel: Sel } | { error: 'limit' | 'target' | 'protected' }

function insertAfter<T>(items: T[], index: number, additions: T[]) {
  return [...items.slice(0, index + 1), ...additions, ...items.slice(index + 1)]
}

function addSections(doc: BuilderDoc, sel: Sel | null, copies: BuilderSection[]) {
  const anchors = new Set(doc.sections.map(s => s.anchor))
  for (const section of copies) {
    if (anchors.has(section.anchor)) section.anchor = ''
    anchors.add(section.anchor)
  }
  const index = sel ? doc.sections.findIndex(s => s.id === sel.sectionId) : doc.sections.length - 1
  const sections = insertAfter(doc.sections, index, copies)
  return { doc: { ...doc, sections }, sel: { kind: 'section' as const, sectionId: copies[0].id } }
}

function addColumn(doc: BuilderDoc, section: BuilderSection, sel: Sel, copy: BuilderColumn): Result {
  const index = sel.kind === 'section' ? section.columns.length - 1 : section.columns.findIndex(c => c.id === sel.columnId)
  if (index < 0) return { error: 'target' }
  const columns = insertAfter(section.columns, index, [copy])
  return {
    doc: patchSection(doc, section.id, { columns }),
    sel: { kind: 'column', sectionId: section.id, columnId: copy.id },
  }
}

function addBlocks(doc: BuilderDoc, section: BuilderSection, sel: Sel, copy: BuilderColumn): Result {
  const column = sel.kind === 'section' ? section.columns[0] : section.columns.find(c => c.id === sel.columnId)
  if (!column || !copy.widgets.length) return { error: 'target' }
  const index = sel.kind === 'widget' ? column.widgets.findIndex(w => w.id === sel.widgetId) : column.widgets.length - 1
  if (sel.kind === 'widget' && index < 0) return { error: 'target' }
  const parent = sel.kind === 'widget' ? column.widgets[index].containerId : undefined
  const groups = copy.containers || []
  // A copied group can be pasted beside its original, even inside another group.
  const ids = new Map(groups.map((group, i) => [group.id, 'g-' + copy.id + '-' + i]))
  const containers = [
    ...(column.containers || []),
    ...groups.map(g => ({ ...g, id: ids.get(g.id)!, parentId: g.parentId ? ids.get(g.parentId) : parent })),
  ]
  const additions = copy.widgets.map(w => ({ ...w, containerId: w.containerId ? ids.get(w.containerId) : parent }))
  const widgets = insertAfter(column.widgets, index, additions)
  const updated = compactContainers({ ...column, widgets, containers })
  return {
    doc: patchColumn(doc, section.id, column.id, updated),
    sel: { kind: 'widget', sectionId: section.id, columnId: column.id, widgetId: additions[0].id },
  }
}

/** Build an atomic edit without normalizing away unrelated unsaved fields. */
export function pasteTransfer(doc: BuilderDoc, sel: Sel | null, fragment: BuilderDoc, kind: TransferKind, pageId: string): Result {
  if (doc.mode !== 'builder' || fragment.mode !== 'builder' || !fragment.sections.length) return { error: 'target' }
  const section = sel && getSection(doc, sel.sectionId)
  if (sel && !section) return { error: 'target' }
  if (fragment.sections.some(s => s.columns.some(c => c.widgets.some(w => !portableWidget(w, pageId))))) return { error: 'protected' }
  try {
    const copies = cloneSections(fragment.sections)
    const source = copies[0].columns[0]
    const result = !sel || !section || kind === 'design' || kind === 'section'
      ? addSections(doc, sel, copies)
      : kind === 'column' ? addColumn(doc, section, sel, source) : addBlocks(doc, section, sel, source)
    if ('error' in result) return result
    if (JSON.stringify(result.doc).length > 600_000) return { error: 'limit' }
    validateBuilderDoc(result.doc)
    return result
  } catch { return { error: 'limit' } }
}
