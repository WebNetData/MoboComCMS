import type { BuilderDoc, BuilderWidget, JsonItem } from './builder'
import { projectTabFlows } from './builder-tab-flow'
import { applyTabCanvas, type tabCanvas } from './builder-tab-canvas'
import { projectTabParents } from './builder-tab-parents'
import { insertTabBlocks, type TabBlock } from './builder-tab-blocks'
import type { ColumnLayout } from './builder-layout'
import { tabImageTarget, type TabImage } from './builder-tab-images'
import { orderedColumn, tabLinkFields } from './builder-tab-layout'

// Each row travels with its own bounded, plain-text choices. Only direct
// children of the selected template can be addressed, never HTML or links.
export const TAB_COPY_LIMIT = 8
const limits = {
  heading: { text: 300 },
  button: { label: 100, secondaryLabel: 100 },
  hero: { eyebrow: 140, title: 400, text: 400, label: 100, secondaryLabel: 100 },
  cta: { title: 400, text: 400, label: 100 },
} as const

function keys(type: string): Record<string, number> {
  return type === 'heading' || type === 'button' || type === 'hero' || type === 'cta' ? limits[type] : {}
}

export function tabCopyValues(row: JsonItem) {
  const values = new Map<string, string>()
  if (!row.templateId) return values
  for (let i = 0; i < TAB_COPY_LIMIT; i++) {
    const raw = row['tabCopy' + i]
    if (typeof raw !== 'string') continue
    const match = /^(([a-z]+):[\w-]{1,64}:([a-zA-Z]+)):([\s\S]+)$/.exec(raw)
    if (!match) continue
    const [, target, type, key, text] = match
    const max = keys(type)[key.replace(/En$/, '')]
    if (typeof max === 'number' && text.length <= max && text.trim()) values.set(target, text)
  }
  return values
}

export function withTabCopy(row: JsonItem, values: ReadonlyMap<string, string>): JsonItem {
  const next = { ...row }
  for (const key of Object.keys(next)) if (/^tabCopy\d+$/.test(key)) delete next[key]
  let i = 0
  for (const [target, value] of values) {
    if (value.trim() && i < TAB_COPY_LIMIT) next['tabCopy' + i++] = target + ':' + value
  }
  return next
}

function fields(widget: BuilderWidget) {
  const { props, id, type } = widget
  return Object.entries(keys(type)).flatMap(([base, max]) => {
    if (props[base + 'Source'] || (base === 'secondaryLabel' && !props.secondaryHref)) return []
    return [base, base + 'En'].map(key => ({
      target: type + ':' + id + ':' + key, key, base, max, text: props[key] || '', type, name: widget.layerName,
    }))
  })
}

export function tabCopyFields(doc: BuilderDoc) {
  return doc.sections.flatMap(section => section.columns.flatMap(column => column.widgets.flatMap(fields)))
}

export function projectTab(doc: BuilderDoc, row: {
  copy: ReadonlyMap<string, string>; images: ReadonlyMap<string, TabImage>
  links: ReadonlyMap<string, string>; order: string[]; flows: ReadonlyMap<string, ColumnLayout>
  parents: ReadonlyMap<string, string>
  blocks: TabBlock[]
  canvas?: ReturnType<typeof tabCanvas>
  templateId?: string
}) {
  const grouped = projectTabParents(insertTabBlocks(applyTabCanvas(doc, row.canvas), row.blocks), row.parents, !!row.templateId)
  return projectTabFlows(applyTabCopy(grouped, row.copy, row.images, row.links, row.order), row.flows)
}

/** Never mutate a cached template or the other panels sharing it. */
export function applyTabCopy(doc: BuilderDoc, values: ReadonlyMap<string, string>, images?: ReadonlyMap<string, TabImage>,
  links?: ReadonlyMap<string, string>, order: string[] = []): BuilderDoc {
  if (!values.size && !images?.size && !links?.size && !order.length) return doc
  const replace = (widget: BuilderWidget) => {
    const updates: JsonItem = {}
    if (links?.size) for (const field of tabLinkFields(widget)) {
      const href = links.get(field.target)
      if (href) updates[field.key] = href
    }
    const target = tabImageTarget(widget)
    const image = target && images?.get(target)
    if (image) {
      if (image.src) updates.src = image.src
      updates.alt = image.alt
    }
    for (const field of fields(widget)) {
      const value = values.get(field.target)
      if (value) updates[field.key] = value
    }
    return Object.keys(updates).length ? { ...widget, props: { ...widget.props, ...updates } } : widget
  }
  return { ...doc, sections: doc.sections.map(section => ({ ...section,
    columns: section.columns.map(column => ({ ...column, widgets: orderedColumn(column, order).map(replace) })),
  })) }
}
