import { isSlotWidget, type BuilderColumn, type BuilderDoc, type BuilderWidget } from '@/modules/site/domain/builder'
import { layoutItems, type LayoutItem } from '@/modules/site/domain/builder-layout'
import { patchColumn, patchSection, type Sel } from './state'

type Failure = 'first' | 'last' | 'protected' | 'missing'
type Result = { error: Failure } | { doc: BuilderDoc; position: number; total: number }
type Direction = -1 | 1

const protectedWidget = (widget: BuilderWidget) => widget.type === 'dashboard-part' || isSlotWidget(widget.type)

function siblingOrder<T>(items: T[], index: number, delta: Direction, protectedItem: (item: T) => boolean):
  { error: Failure } | { ordered: T[]; position: number; total: number } {
  if (index < 0) return { error: 'missing' as const }
  if (protectedItem(items[index])) return { error: 'protected' as const }
  const neighbor = index + delta
  if (neighbor < 0) return { error: 'first' as const }
  if (neighbor >= items.length) return { error: 'last' as const }
  if (protectedItem(items[neighbor])) return { error: 'protected' as const }
  const ordered = [...items]
  ordered[index] = items[neighbor]
  ordered[neighbor] = items[index]
  return { ordered, position: neighbor + 1, total: ordered.length }
}

type ItemPosition = { siblings: LayoutItem[]; index: number }

function locateWidget(siblings: LayoutItem[], widgetId: string, parent?: ItemPosition): { item: ItemPosition; parent?: ItemPosition } | undefined {
  for (const [index, layer] of siblings.entries()) {
    const item = { siblings, index }
    if ('widget' in layer) {
      if (layer.widget.id === widgetId) return { item, parent }
    } else {
      const match = locateWidget(layer.children, widgetId, item)
      if (match) return match
    }
  }
}

function flattened(items: LayoutItem[]): BuilderWidget[] {
  return items.flatMap(item => 'widget' in item ? [item.widget] : flattened(item.children))
}

function protectedLayer(item: LayoutItem): boolean {
  return 'widget' in item ? protectedWidget(item.widget) : item.children.some(protectedLayer)
}

function moveBlock(doc: BuilderDoc, column: BuilderColumn, ref: Extract<Sel, { kind: 'widget' }>, delta: Direction, group = false): Result {
  // Swapping wrapper siblings keeps every member's container and grid span.
  const tree = layoutItems(column)
  const match = locateWidget(tree, ref.widgetId)
  const target = group ? match?.parent : match?.item
  if (!target) return { error: 'missing' }
  const { siblings, index } = target
  const result = siblingOrder(siblings, index, delta, protectedLayer)
  if ('error' in result) return result
  siblings.splice(0, siblings.length, ...result.ordered)
  const next = patchColumn(doc, ref.sectionId, ref.columnId, { widgets: flattened(tree) })
  return { doc: next, position: result.position, total: result.total }
}

export function moveParentGroup(doc: BuilderDoc, target: Sel, delta: Direction): Result {
  if (doc.mode !== 'builder' || target.kind !== 'widget') return { error: 'missing' }
  const section = doc.sections.find(section => section.id === target.sectionId)
  const column = section?.columns.find(column => column.id === target.columnId)
  return column ? moveBlock(doc, column, target, delta, true) : { error: 'missing' }
}

function fullySelected(item: LayoutItem, selected: ReadonlySet<string>): boolean {
  return 'widget' in item ? selected.has(item.widget.id) : item.children.every(child => fullySelected(child, selected))
}

function moveSelectedSiblings(items: LayoutItem[], moving: ReadonlySet<LayoutItem>, delta: Direction): Failure | undefined {
  // Iterate from the leading edge. Each swap moves a member of the run past
  // the same unselected neighbor until the entire run has moved one step.
  for (let offset = 0; offset < items.length; offset++) {
    const index = delta < 0 ? offset : items.length - 1 - offset
    const item = items[index]
    if (!moving.has(item)) continue
    const neighbor = index + delta
    const crossed = items[neighbor]
    if (!crossed) return delta < 0 ? 'first' : 'last'
    if (protectedLayer(crossed)) return 'protected'
    items[index] = crossed
    items[neighbor] = item
  }
}

function moveSelectionInTree(items: LayoutItem[], selected: ReadonlySet<string>, delta: Direction): Failure | undefined {
  const moving = new Set<LayoutItem>()
  for (const item of items) {
    // When the entire group is selected, move it here and leave its internals alone.
    if (fullySelected(item, selected)) moving.add(item)
    else if ('group' in item) {
      const failure = moveSelectionInTree(item.children, selected, delta)
      if (failure) return failure
    }
  }
  return moveSelectedSiblings(items, moving, delta)
}

export function moveSelectedLayers(doc: BuilderDoc, selected: ReadonlySet<string>, delta: Direction): { doc: BuilderDoc } | { error: Failure } {
  if (doc.mode !== 'builder' || !selected.size) return { error: 'missing' }
  const found = new Set<string>()
  const affected: BuilderColumn[] = []
  let hasProtected = false
  for (const section of doc.sections) for (const column of section.columns) {
    const selection = column.widgets.filter(widget => selected.has(widget.id))
    if (!selection.length) continue
    for (const widget of selection) found.add(widget.id)
    hasProtected ||= selection.some(protectedWidget)
    affected.push(column)
  }
  if (found.size !== selected.size) return { error: 'missing' }
  if (hasProtected) return { error: 'protected' }

  const changed = new Map<BuilderColumn, BuilderColumn>()
  for (const column of affected) {
    // Only wrapper arrays are mutated. A later failure discards every local move.
    const tree = layoutItems(column)
    const error = moveSelectionInTree(tree, selected, delta)
    if (error) return { error }
    changed.set(column, { ...column, widgets: flattened(tree) })
  }
  const sections = doc.sections.map(section => section.columns.some(column => changed.has(column))
    ? { ...section, columns: section.columns.map(column => changed.get(column) ?? column) }
    : section)
  return { doc: { ...doc, sections } }
}

export function moveLayer(doc: BuilderDoc, target: Sel, delta: Direction): Result {
  if (doc.mode !== 'builder') return { error: 'missing' }
  const index = doc.sections.findIndex(section => section.id === target.sectionId)
  const section = doc.sections[index]
  if (!section) return { error: 'missing' }
  const protectedColumn = (column: BuilderColumn) => column.widgets.some(protectedWidget)
  if (target.kind === 'section') {
    const result = siblingOrder(doc.sections, index, delta, entry => entry.columns.some(protectedColumn))
    if ('error' in result) return result
    return { doc: { ...doc, sections: result.ordered }, position: result.position, total: result.total }
  }
  const ci = section.columns.findIndex(column => column.id === target.columnId)
  if (ci < 0) return { error: 'missing' }
  if (target.kind === 'column') {
    const result = siblingOrder(section.columns, ci, delta, protectedColumn)
    if ('error' in result) return result
    return { doc: patchSection(doc, section.id, { columns: result.ordered }), position: result.position, total: result.total }
  }
  return moveBlock(doc, section.columns[ci], target, delta)
}
