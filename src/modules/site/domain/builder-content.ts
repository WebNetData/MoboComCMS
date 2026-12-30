import { linkedTemplates, tabResolver, tabRows } from './builder-embeds'
import type { BuilderValues } from './builder-surfaces'
import { visibleDesign } from './builder-visibility'
import type { BuilderDoc, BuilderWidget } from './builder'
import { plainText } from '@/shared/text/plain'

const WIDGET_MODULE: Partial<Record<string, string>> = { hosting: 'hosting', plans: 'vpn', network: 'vpn', posts: 'journal', products: 'store', 'vip-cta': 'membership' }
export const builderMediaModule = (source: string) => source.startsWith('software-') ? 'software' : source.startsWith('cinema-') ? 'cinema' : source.startsWith('games-') ? 'games' : 'music'
export const builderWidgetModule = (widget: BuilderWidget) => widget.type === 'media' ? builderMediaModule(widget.props.source || '') : WIDGET_MODULE[widget.type]

export { linkedTemplates }

export function hasTabContent(doc: BuilderDoc | undefined, modules: Record<string, boolean>,
  lookup: (id: string) => BuilderDoc | undefined, depth: number): doc is BuilderDoc {
  return !!doc?.sections.some(section => section.columns.some(column => column.widgets.some(widget => {
    if (widget.type === 'template') return depth < 3 && hasTabContent(lookup(widget.props.templateId), modules, lookup, depth + 1)
    const owner = builderWidgetModule(widget)
    return !owner || modules[owner] !== false
  })))
}

const TEXT_FIELDS: Partial<Record<BuilderWidget['type'], string[]>> = {
  heading: ['text'], hero: ['eyebrow', 'title', 'text'], cta: ['title', 'text'], 'icon-box': ['title', 'text'],
  list: ['title'], faq: ['title'], testimonials: ['title'], pricing: ['title'], countdown: ['title', 'text'],
  posts: ['title'], products: ['title'], media: ['title'], 'vip-cta': ['title', 'text'],
}
const ITEM_FIELDS: Partial<Record<BuilderWidget['type'], string[]>> = {
  hotspots: ['title', 'text'], 'filter-gallery': ['title', 'group'],
  list: ['title', 'text'], faq: ['q', 'a'], testimonials: ['quote', 'name', 'role'],
  stats: ['value', 'label'], counters: ['value', 'label'], progress: ['label'], carousel: ['title'],
}

/** Authored words shown by the saved design. Never inspect URLs, scripts, CSS, form answers or feed configuration. */
export function builderContentText(doc: BuilderDoc, locale: 'fa' | 'en', templates: ReadonlyMap<string, BuilderDoc> = new Map(), modules: Record<string, boolean> = {}, retired?: ReadonlySet<string>, entry?: BuilderValues): string {
  const now = Date.now()
  // Public descriptions always use the guest projection, including embedded templates.
  const visible = (design: BuilderDoc) => visibleDesign(design, locale, modules, now, entry, 'guest')
  const resolveTab = tabResolver(templates, retired, doc)
  const lookup = (id: string) => {
    const child = templates.get(id)
    return child && visible(child)
  }
  const parts: string[] = []
  let characters = 0, visited = 0
  const add = (value: unknown) => {
    if (characters >= 2000 || typeof value !== 'string') return
    const text = plainText(value, 2000 - characters)
    if (text) { parts.push(text); characters += text.length }
  }
  const pick = (row: Record<string, unknown>, key: string) => locale === 'fa' ? row[key] || row[key+'En'] : row[key+'En'] || row[key]
  const visit = (current: BuilderDoc, depth: number) => {
    if (depth === 0 && current.mode === 'code') { add(current.code.html); return }
    for (const section of visible(current).sections) for (const column of section.columns) for (const widget of column.widgets) {
      if (++visited > 1000 || characters >= 2000) return
      const owner = builderWidgetModule(widget), props = widget.props
      // Navigation may be shared across many pages. Keep it out of the page description.
      if (widget.type === 'nav') continue
      if (owner && modules[owner] === false) continue
      if (widget.type === 'tabs') {
        for (const row of tabRows(props.items)) {
          add(locale === 'fa' ? row.title || row.titleEn : row.titleEn || row.title)
          const child = resolveTab(row.templateId, depth)
          if (child && hasTabContent(visible(child), modules, lookup, depth + 1)) visit(child, depth + 1)
          else add(locale === 'fa' ? row.text || row.textEn : row.textEn || row.text)
        }
        continue
      }
      if (depth < 3) for (const id of linkedTemplates(widget)) {
        const nested = templates.get(id)
        if (nested) visit(nested, depth + 1)
      }
      if (widget.type === 'text') add(locale === 'fa' ? props.html : props.htmlEn || props.html)
      else if (widget.type === 'html') add(props.html)
      else for (const key of TEXT_FIELDS[widget.type] || []) add(pick(props, key))
      if (ITEM_FIELDS[widget.type] && props.items) {
        try {
          const rows: unknown = JSON.parse(props.items)
          if (Array.isArray(rows)) for (const row of rows.slice(0, 100)) {
            if (!row || typeof row !== 'object' || Array.isArray(row)) continue
            if (widget.type === 'hotspots' && row.marker === 'label') add(pick(row, 'label'))
            for (const key of ITEM_FIELDS[widget.type]!) add(pick(row, key))
          }
        } catch { /* An invalid optional list has no public words. */ }
      }
    }
  }
  visit(doc, 0)
  return parts.join(' ')
}
