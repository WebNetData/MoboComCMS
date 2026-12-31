import {
  BUILDER_ITEMS_LIMIT, BUILDER_ITEM_TEXT_LIMIT, safeSrc, validBuilderLink, widgetLinkLimit, widgetTextLimit,
  type BuilderWidget, type JsonItem, type WidgetType,
} from './builder'
import { hasCanvasItems, readCanvasItems, type CanvasField as TextField } from './builder-canvas-items'

export type CanvasField = TextField & { linkSource?: string }
type CanvasLinkTarget = { property: 'href' | 'secondaryHref' | 'href2'; value: string; limit: number }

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

function singleLink(widget: BuilderWidget, field: TextField): CanvasLinkTarget | undefined {
  if (!(field.value.trim() || field.fallback.trim())) return
  const primary = field.field === 'label' && (
    widget.type === 'button' || widget.type === 'cta' || widget.type === 'hero'
    || widget.type === 'image' || widget.type === 'alert'
  )
  const secondary = field.field === 'secondaryLabel' && (widget.type === 'button' || widget.type === 'hero')
  if (!primary && !secondary) return
  const property = secondary ? 'secondaryHref' : 'href'
  const limit = widgetLinkLimit(widget.type, property)
  if (!limit || widget.props[property + 'Source']) return
  const value = widget.props[property] || ''
  if (widget.type === 'image' && (!widget.props.src || !value)) return
  if (widget.type === 'alert' && (!value || value === '#' || !validCanvasLink(value, limit))) return
  if (secondary && !value) return
  return { property, value, limit }
}

function rowLink(widget: BuilderWidget, field: TextField, row?: JsonItem): CanvasLinkTarget | undefined {
  if (!row || !(field.value.trim() || field.fallback.trim()) || row[field.field + 'Source']) return
  if (field.field !== 'label' && (widget.type !== 'slides' || field.field !== 'label2')) return
  if (widget.type !== 'slides' && widget.type !== 'pricing') return
  if (!row.title && !row.titleEn && (widget.type !== 'slides' || !safeSrc(row.src))) return
  const property = field.field === 'label2' ? 'href2' : 'href'
  if (row[property + 'Source']) return
  return { property, value: row[property] || '', limit: BUILDER_ITEM_TEXT_LIMIT }
}

export function validCanvasLink(value: string, limit: number) {
  return validBuilderLink(value, limit)
}

export function canvasTextField(widget: BuilderWidget, key: string): CanvasField | undefined {
  const english = key.endsWith('En')
  const field = english ? key.slice(0, -2) : key
  if (!fields[widget.type]?.includes(field) || widget.props[field + 'Source']) return
  const limit = widgetTextLimit(widget.type, key)
  if (!limit) return
  const value = widget.props[key] || ''
  const fallback = widget.type === 'alert' ? '' : widget.props[english ? field : field + 'En'] || ''
  const target = { key, field, english, value, fallback, limit }
  const link = singleLink(widget, target)
  return link ? { ...target, linkSource: link.value } : target
}

/** Only the literal destination paired with the selected label may be edited. */
export function canvasLink(widget: BuilderWidget, field: CanvasField): { value: string; limit: number } | undefined {
  const items = field.row ? readCanvasItems(widget) : undefined
  const current = items?.byKey.get(field.key) ?? canvasTextField(widget, field.key)
  if (!sameField(current, field)) return
  const target = current.row ? rowLink(widget, current, items?.rows[current.row.index]) : singleLink(widget, current)
  if (target) return { value: target.value, limit: target.limit }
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

function sameField(current: CanvasField | undefined, expected: CanvasField | undefined): current is CanvasField {
  return !!current && !!expected && current.key === expected.key && current.field === expected.field
    && current.english === expected.english && current.limit === expected.limit
    && current.value === expected.value && current.fallback === expected.fallback && current.linkSource === expected.linkSource
    && current.row?.source === expected.row?.source && current.row?.index === expected.row?.index
    && current.row?.property === expected.row?.property
}

export function canvasEdit(widget: BuilderWidget, selected: CanvasField[], changes: Record<string, string>, links: Record<string, string> = {}) {
  if (selected.some(item => item.row && item.row.source !== widget.props.items)) return { error: 'stale' } as const
  const props = { ...widget.props }
  const items = readCanvasItems(widget)
  const fieldFor = (key: string) => items?.byKey.get(key) ?? canvasTextField(widget, key)
  const selectedField = (key: string) => {
    const target = fieldFor(key)
    return sameField(target, selected.find(item => item.key === key)) ? target : undefined
  }
  const destinations = new Map<string, { property: string; index?: number; value: string; current: string }>()
  // Validate against the original rows even when a caption changes in this edit.
  for (const [key, raw] of Object.entries(links)) {
    const field = selectedField(key)
    if (!field) return { error: 'stale' } as const
    const index = field.row?.index
    const target = index === undefined ? singleLink(widget, field) : rowLink(widget, field, items?.rows[index])
    if (!target) return { error: 'stale' } as const
    if (!validCanvasLink(raw, target.limit)) return { error: 'link' } as const
    const value = raw.trim()
    const id = (index === undefined ? 'prop' : index) + ':' + target.property
    if (destinations.has(id) && destinations.get(id)?.value !== value) return { error: 'link' } as const
    destinations.set(id, { property: target.property, index, value, current: target.value })
  }
  let itemsChanged = false
  let changed = false
  for (const [key, raw] of Object.entries(changes)) {
    const target = selectedField(key)
    if (!target || typeof raw !== 'string') return { error: 'stale' } as const
    if (raw.length > target.limit) return { error: 'length' } as const
    const value = raw.trim()
    if (value === target.value) continue
    if (target.row && items) {
      items.rows[target.row.index][target.row.property] = value
      itemsChanged = true
    } else props[key] = value
    changed = true
  }
  for (const { property, index, value, current } of destinations.values()) {
    if (current === value) continue
    if (index !== undefined && items) {
      items.rows[index][property] = value
      itemsChanged = true
    } else props[property] = value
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
