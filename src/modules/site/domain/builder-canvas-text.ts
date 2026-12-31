import { widgetTextLimit, type BuilderWidget, type WidgetType } from './builder'

// Only literal labels rendered as React text. Never accept arbitrary
// property names, markup, URLs, structured fields or a dynamic source.
const fields: Partial<Record<WidgetType, readonly string[]>> = {
  heading: ['text'],
  hero: ['eyebrow', 'title', 'text', 'label', 'secondaryLabel'],
  cta: ['title', 'text', 'label'],
  button: ['label', 'secondaryLabel'],
  image: ['label'],
  'icon-box': ['title', 'text'],
  alert: ['title', 'text', 'label'],
}

export function canvasTextField(widget: BuilderWidget, key: string) {
  const english = key.endsWith('En')
  const field = english ? key.slice(0, -2) : key
  if (!fields[widget.type]?.includes(field) || widget.props[field + 'Source']) return
  const limit = widgetTextLimit(widget.type, key)
  if (!limit) return
  const value = widget.props[key] || ''
  const fallback = widget.type === 'alert' ? '' : widget.props[english ? field : field + 'En'] || ''
  return { key, field, english, value, fallback, limit }
}

export type CanvasField = NonNullable<ReturnType<typeof canvasTextField>>

export function canvasTextKey(widget: BuilderWidget, locale: 'fa' | 'en', field: string) {
  const key = locale === 'en' && widget.type !== 'alert' ? field + 'En' : field
  return canvasTextField(widget, key)?.key
}

export function hasCanvasText(widget: BuilderWidget | null) {
  return !!widget && fields[widget.type]?.some(field => {
    const target = canvasTextField(widget, field)
    return target && (target.value || target.fallback)
  })
}

export function changedCanvasProps(widget: BuilderWidget, selected: CanvasField[], changes: Record<string, string>) {
  const props = { ...widget.props }
  let changed = false
  for (const [key, raw] of Object.entries(changes)) {
    const expected = selected.find(item => item.key === key)
    const target = canvasTextField(widget, key)
    if (!target || !expected || target.value !== expected.value || target.fallback !== expected.fallback
      || typeof raw !== 'string' || raw.length > target.limit) return
    const value = raw.trim()
    if (value === target.value) continue
    props[key] = value
    changed = true
  }
  return changed ? props : undefined
}
