import type { BuilderDoc, BuilderWidget, JsonItem } from './builder'
import { splitCountdownDate } from './builder-countdown'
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
  countdown: { until: 40, title: 300, done: 300, label: 100 },
  'icon-box': { title: 200, text: 400 },
  'flip-box': { title: 160, text: 400, backTitle: 160, backText: 400, label: 80 },
  'animated-headline': { before: 160, words: 400, after: 160 },
  marquee: { text: 400 },
  alert: { title: 200, text: 400, label: 80 },
  rating: { count: 60, label: 160 },
  'video-box': { title: 200, text: 400 },
  list: { title: 300 }, faq: { title: 300 }, pricing: { title: 300 }, testimonials: { title: 300 },
  logos: { title: 160 },
} as const satisfies Partial<Record<BuilderWidget['type'], Record<string, number>>>

function keys(type: string): Record<string, number> {
  return Object.hasOwn(limits, type) ? limits[type as keyof typeof limits] : {}
}

function isLocalized(type: string, base: string) {
  return base !== 'until' && !['flip-box', 'animated-headline', 'marquee', 'alert', 'rating', 'video-box', 'logos'].includes(type)
}

function validCopy(base: string, text: string, max: number) {
  return typeof max === 'number' && text.length <= max && !!text.trim()
    && (base !== 'until' || !!splitCountdownDate(text).local)
}

export function tabCopyValues(row: JsonItem) {
  const values = new Map<string, string>()
  if (!row.templateId) return values
  for (let i = 0; i < TAB_COPY_LIMIT; i++) {
    const raw = row['tabCopy' + i]
    if (typeof raw !== 'string') continue
    const match = /^(([a-z-]+):[\w-]{1,64}:([a-zA-Z]+)):([\s\S]+)$/.exec(raw)
    if (!match) continue
    const [, target, type, key, text] = match
    const base = key.replace(/En$/, '')
    if ((base === key || isLocalized(type, base)) && validCopy(base, text, keys(type)[base])) values.set(target, text)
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
    if (type === 'countdown' && ((base === 'done' && props.expiry === 'hide') || (base === 'label' && props.expiry !== 'button'))) return []
    const localized = isLocalized(type, base)
    return (localized ? [base, base + 'En'] : [base]).map(key => ({
      localized,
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
  // A removed template child can share an ID with a panel-local block. Never apply stale overrides to it.
  const template = applyTabCopy(applyTabCanvas(doc, row.canvas), row.copy, row.images, row.links)
  const grouped = projectTabParents(insertTabBlocks(template, row.blocks), row.parents, !!row.templateId)
  return projectTabFlows(row.order.length ? orderTab(grouped, row.order) : grouped, row.flows)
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
      if (value && validCopy(field.base, value, field.max)) updates[field.key] = value
    }
    return Object.keys(updates).length ? { ...widget, props: { ...widget.props, ...updates } } : widget
  }
  return orderTab(doc, order, replace)
}

function orderTab(doc: BuilderDoc, order: string[], replace?: (widget: BuilderWidget) => BuilderWidget): BuilderDoc {
  return { ...doc, sections: doc.sections.map(section => ({ ...section,
    columns: section.columns.map(column => {
      const widgets = orderedColumn(column, order)
      return { ...column, widgets: replace ? widgets.map(replace) : widgets }
    }),
  })) }
}
