import { BUILDER_ITEMS_LIMIT, widgetTextLimit, type BuilderWidget, type WidgetType } from './builder'
import { hasCanvasItems, readCanvasItems, type CanvasField } from './builder-canvas-items'

export type { CanvasField } from './builder-canvas-items'

// Only literal labels rendered as React text. Never accept arbitrary
// property names, markup, URLs or a dynamic source. Rows have their own rules.
const fields: Partial<Record<WidgetType, readonly string[]>> = {
  heading: ['text'],
  hero: ['eyebrow', 'title', 'text', 'label', 'secondaryLabel'],
  cta: ['title', 'text', 'label'],
  button: ['label', 'secondaryLabel'],
  image: ['label'],
  'icon-box': ['title', 'text'],
  alert: ['title', 'text', 'label'],
  list: ['title'], faq: ['title'], pricing: ['title'], testimonials: ['title'],
}

export function canvasTextField(widget: BuilderWidget, key: string): CanvasField | undefined {
  const english = key.endsWith('En')
  const field = english ? key.slice(0, -2) : key
  if (!fields[widget.type]?.includes(field) || widget.props[field + 'Source']) return
  const limit = widgetTextLimit(widget.type, key)
  if (!limit) return
  const value = widget.props[key] || ''
  const fallback = widget.type === 'alert' ? '' : widget.props[english ? field : field + 'En'] || ''
  return { key, field, english, value, fallback, limit }
}

export function canvasTextKey(widget: BuilderWidget, locale: 'fa' | 'en', field: string) {
  const key = locale === 'en' && widget.type !== 'alert' ? field + 'En' : field
  return canvasTextField(widget, key)?.key
}

export function hasCanvasText(widget: BuilderWidget | null) {
  return !!widget && (hasCanvasItems(widget) || fields[widget.type]?.some(field => {
    const target = canvasTextField(widget, field)
    return target && (target.value || target.fallback)
  }))
}

export function canvasEdit(widget: BuilderWidget, selected: CanvasField[], changes: Record<string, string>) {
  if (selected.some(item => item.row && item.row.source !== widget.props.items)) return { error: 'stale' } as const
  const props = { ...widget.props }
  const items = readCanvasItems(widget)
  let itemsChanged = false
  let changed = false
  for (const [key, raw] of Object.entries(changes)) {
    const expected = selected.find(item => item.key === key)
    const target = items?.byKey.get(key) ?? canvasTextField(widget, key)
    if (!target || !expected || target.value !== expected.value || target.fallback !== expected.fallback
      || target.row?.source !== expected.row?.source || typeof raw !== 'string') return { error: 'stale' } as const
    if (raw.length > target.limit) return { error: 'length' } as const
    const value = raw.trim()
    if (value === target.value) continue
    if (target.row && items) {
      items.rows[target.row.index][target.row.property] = value
      itemsChanged = true
    } else props[key] = value
    changed = true
  }
  if (itemsChanged && items) {
    props.items = JSON.stringify(items.rows)
    if (props.items.length > BUILDER_ITEMS_LIMIT) return { error: 'length' } as const
  }
  return changed ? { props } : { error: 'unchanged' } as const
}

export function changedCanvasProps(widget: BuilderWidget, selected: CanvasField[], changes: Record<string, string>) {
  return canvasEdit(widget, selected, changes).props
}
