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

function parentItems(items: LayoutItem[], widgetId: string): LayoutItem[] | null {
  for (const item of items) {
    if ('widget' in item) {
      if (item.widget.id === widgetId) return items
    } else {
      const match = parentItems(item.children, widgetId)
      if (match) return match
    }
  }
  return null
}

function flattened(items: LayoutItem[]): BuilderWidget[] {
  return items.flatMap(item => 'widget' in item ? [item.widget] : flattened(item.children))
}

function moveBlock(doc: BuilderDoc, column: BuilderColumn, ref: Extract<Sel, { kind: 'widget' }>, delta: Direction): Result {
  // layoutItems creates a new wrapper tree. Swapping siblings there preserves each
  // group as one ordered unit and keeps every widget's container and grid span.
  const tree = layoutItems(column)
  const siblings = parentItems(tree, ref.widgetId)
  if (!siblings) return { error: 'missing' }
  const index = siblings.findIndex(item => 'widget' in item && item.widget.id === ref.widgetId)
  const result = siblingOrder(siblings, index, delta, item => 'widget' in item && protectedWidget(item.widget))
  if ('error' in result) return result
  siblings.splice(0, siblings.length, ...result.ordered)
  const next = patchColumn(doc, ref.sectionId, ref.columnId, { widgets: flattened(tree) })
  return { doc: next, position: result.position, total: result.total }
}

/** Every action reorders siblings in one immutable transition. No IDs are regenerated. */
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
