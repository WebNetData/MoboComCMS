import { WIDGET_LABELS, type BuilderDoc, type BuilderWidget } from '@/modules/site/domain/builder'
import type { Sel } from './state'

const contentKeys = ['title', 'titleEn', 'text', 'textEn', 'label', 'labelEn', 'heading', 'description',
  'alt', 'question', 'answer', 'q', 'a', 'name'] as const
const plainText = (value: string) => value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()

function widgetText(widget: BuilderWidget) {
  const props = widget.props
  const direct = [...contentKeys.map(key => props[key]), props.html]
  if (!props.items) return direct.filter(Boolean).map(plainText).filter(Boolean)
  let items: unknown
  try { items = JSON.parse(props.items) } catch { /* Older documents may contain malformed item data. */ }
  const rows = Array.isArray(items) ? items.flatMap((item: unknown) =>
    item && typeof item === 'object'
      ? contentKeys.map(key => (item as Record<string, unknown>)[key]).filter((value): value is string => typeof value === 'string')
      : typeof item === 'string' ? [item] : []) : []
  return [...direct, ...rows].filter(Boolean).map(plainText).filter(Boolean)
}

export type Layer = { target: Sel; layerName?: string; en: string; fa: string; path: string; anchor?: string; group?: string; texts: string[] }

export function collectLayers(sections: BuilderDoc['sections']) {
  const layers: Layer[] = []
  sections.forEach((section, si) => {
    const sectionId = section.id
    const path = String(si + 1)
    const anchor = section.anchor
    layers.push({ target: { kind: 'section', sectionId }, en: 'Section', fa: 'بخش', layerName: section.layerName, path, anchor, texts: [] })
    section.columns.forEach((column, ci) => {
      const columnId = column.id
      const columnPath = `${path}.${ci + 1}`
      const groups = new Map(column.containers?.map(container => [container.id, container.name]))
      layers.push({ target: { kind: 'column', sectionId, columnId }, en: 'Column', fa: 'ستون', layerName: column.layerName, path: columnPath, anchor, texts: [] })
      column.widgets.forEach((widget, wi) => layers.push({
        target: { kind: 'widget', sectionId, columnId, widgetId: widget.id },
        ...WIDGET_LABELS[widget.type], layerName: widget.layerName, path: `${columnPath}.${wi + 1}`, anchor,
        group: widget.containerId ? groups.get(widget.containerId) : undefined, texts: widgetText(widget),
      }))
    })
  })
  return layers
}
