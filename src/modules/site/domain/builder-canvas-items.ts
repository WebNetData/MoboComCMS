import {
  BUILDER_ITEM_TEXT_LIMIT, BUILDER_ITEMS_LIMIT, widgetItemLimit,
  type BuilderWidget, type JsonItem, type WidgetType,
} from './builder'

// Mirror how the renderer reads literal fields. Never infer editability from
// the presence of a string in JSON (links, images and effects are strings too).
type Rules = { localized?: readonly string[]; shared?: readonly string[] }
const labels: Rules = { localized: ['label'] }
const fields: Partial<Record<WidgetType, Rules>> = {
  list: { localized: ['title', 'text'] },
  slides: { localized: ['eyebrow', 'title', 'text', 'label', 'label2'] },
  'filter-gallery': { localized: ['title'] },
  faq: { localized: ['q', 'a'] },
  stats: labels, counters: labels, progress: labels,
  testimonials: { localized: ['quote', 'role'], shared: ['name'] },
  pricing: { localized: ['title', 'label'] },
  steps: { shared: ['title', 'text'] },
  timeline: { shared: ['date', 'title', 'text'] },
  team: { shared: ['name', 'role', 'text'] },
  accordion: { shared: ['title'] },
}

export type CanvasField = {
  key: string; field: string; english: boolean; value: string; fallback: string; limit: number
  row?: { index: number; property: string; source: string }
}

export function canvasItemKey(type: WidgetType, locale: 'fa' | 'en', index: number, field: string) {
  const rule = fields[type]
  if (!rule || !Number.isInteger(index) || index < 0 || index >= (widgetItemLimit(type) ?? 0)) return
  const localized = rule.localized?.includes(field)
  if (!localized && !rule.shared?.includes(field)) return
  return 'items.' + index + '.' + field + (localized && locale === 'en' ? 'En' : '')
}

export function readCanvasRows(widget: BuilderWidget) {
  const source = widget.props.items
  if (!source || source.length > BUILDER_ITEMS_LIMIT) return
  let rows: JsonItem[]
  try { rows = JSON.parse(source) } catch { return }
  if (!Array.isArray(rows) || rows.length > (widgetItemLimit(widget.type) ?? 0)) return
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row) ||
      Object.entries(row).some(([key, value]) => !/^[a-zA-Z][a-zA-Z0-9]{0,20}$/.test(key)
        || typeof value !== 'string' || value.length > BUILDER_ITEM_TEXT_LIMIT)) return
  }
  return rows
}

export function readCanvasItems(widget: BuilderWidget) {
  const rule = fields[widget.type]
  if (!rule) return
  const source = widget.props.items
  const rows = readCanvasRows(widget)
  if (!rows) return
  const byKey = new Map<string, CanvasField>()
  for (const [index, row] of rows.entries()) {
    function add(field: string, localized: boolean, english: boolean) {
      const key = canvasItemKey(widget.type, english ? 'en' : 'fa', index, field)
      const property = english ? field + 'En' : field
      const value = row[property] || ''
      const fallback = localized ? row[english ? field : field + 'En'] || '' : ''
      const blankPhotoTitle = widget.type === 'filter-gallery' && field === 'title' && !!row.src
      if (key && (value || fallback || blankPhotoTitle)) byKey.set(key, {
        key, field, english, value, fallback, limit: BUILDER_ITEM_TEXT_LIMIT,
        row: { index, property, source },
      })
    }
    for (const field of rule.localized ?? []) { add(field, true, false); add(field, true, true) }
    for (const field of rule.shared ?? []) add(field, false, false)
  }
  return { rows, byKey }
}

export function hasCanvasItems(widget: BuilderWidget) {
  if (widget.type === 'slides' || widget.type === 'filter-gallery') return !!readCanvasItems(widget)?.byKey.size
  return !!fields[widget.type] && !!widget.props.items && widget.props.items !== '[]'
}
