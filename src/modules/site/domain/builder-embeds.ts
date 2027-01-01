import { slideEffect } from './builder-deck'
import { BLANK_PANEL, panelColumns, tabCanvas, type PanelSection } from './builder-tab-canvas'
import { tabCopyValues } from './builder-tab-copy'
import { tabImageValues } from './builder-tab-images'
import { tabFlows } from './builder-tab-flow'
import { tabParents } from './builder-tab-parents'
import { tabLinks, tabOrder } from './builder-tab-layout'
import { defaultSectionStyle, emptyDoc, safeSrc, TAB_LIMIT, tabBlocks, validBuilderLink, type BuilderDoc, type BuilderWidget, type JsonItem } from './builder'
import { portableWidget } from './builder-transfer'
import { menuPanels } from './builder-menu'

type PanelShape = Pick<PanelSection, 'columns' | 'id'>

export function blankTabDoc(rows: PanelShape[]): BuilderDoc {
  return { ...emptyDoc(), sections: rows.map(row => ({
    id: 'blank-panel-' + row.id, anchor: '', style: { ...defaultSectionStyle(), paddingY: 0, width: 'full' },
    columns: panelColumns(row).map(id => ({ id, width: Math.round(100 / row.columns), widgets: [] })),
  })) }
}

// Internal keys only cache empty geometry. Widths, spacing and widgets are
// projected per entry and never shared across two identical row sequences.
export const isBlankTabKey = (key: string) => /^@blank-(?:[1-8][1-4]){1,8}$/.test(key)

function blankShape(key: string) {
  const digits = key.slice(BLANK_PANEL.length + 1)
  return Array.from({ length: digits.length / 2 }, (_, i) => ({
    id: Number(digits[2 * i]), columns: Number(digits[2 * i + 1]),
  }))
}

/** One parser for tab titles, references and fallback text on all read paths. */

export function tabRows(raw: string | undefined) {
  let rows: unknown
  try { rows = JSON.parse(raw || '[]') } catch { return [] }
  if (!Array.isArray(rows) || rows.length > TAB_LIMIT) return []
  return rows.flatMap((row: JsonItem, index) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return []
    const field = (key: string) => typeof row[key] === 'string' ? row[key].trim() : ''
    const title = field('title'), titleEn = field('titleEn')
    if (!title && !titleEn) return []
    const templateId = /^[a-zA-Z0-9_-]{1,80}$/.test(field('templateId')) ? field('templateId') : ''
    let blocks: ReturnType<typeof tabBlocks> = []
    try { blocks = tabBlocks(row) } catch { /* Invalid embedded data cannot replace the shared design. */ }
    const canvas = tabCanvas(row)
    const designKey = templateId || (canvas && blocks.length ? BLANK_PANEL + '-' + canvas.map(r => String(r.id) + r.columns).join('') : '')
    return [{ title, titleEn, text: field('text'), textEn: field('textEn'), templateId, designKey, canvas, copy: tabCopyValues(row),
      blocks, flows: tabFlows(row), parents: tabParents(row),
      images: tabImageValues(row, safeSrc), links: tabLinks(row, validBuilderLink), order: tabOrder(row),
      index, effect: slideEffect(field('slideEffect')), initial: row.initial === '1' }]
  })
}

export function linkedTemplates(widget: BuilderWidget) {
  const { type, props } = widget
  if (type === 'nav') return menuPanels(props).map(panel => panel.templateId)
  if (type === 'tabs') return tabRows(props.items).map(row => row.templateId).filter(Boolean)
  if (type === 'content-switch') return [props.templateId, props.otherId].filter(Boolean)
  return (type === 'template' || type === 'panel') && props.templateId ? [props.templateId] : []
}

function references(widget: BuilderWidget) {
  if (widget.type === 'tabs') return tabRows(widget.props.items)
    .filter(row => row.designKey).map(row => ({ id: row.designKey, extra: row.blocks.length + (row.canvas?.length ?? 1) - 1 }))
  return linkedTemplates(widget).map(id => ({ id, extra: 0 }))
}

export function canUseTabTemplate(doc: BuilderDoc | undefined): doc is BuilderDoc {
  if (!doc || doc.mode !== 'builder' || doc.code?.advanced || !doc.sections.length) return false
  return doc.sections.every(section => section.columns.every(column => column.widgets.every(widget =>
    widget.type !== 'component' && portableWidget(widget, ''))))
}

export type TabResolver = (id: string, depth: number, menu?: boolean) => BuilderDoc | undefined

const cacheKey = (id: string, depth: number, menu: boolean) => (menu ? 'menu:' : 'tab:') + depth + ':' + id

/** A nested tab is always visual, including through other template widgets.
 * Count repeated branches separately, reject cycles and keep the existing three-level depth.
 * The resolver lives for one render/check and never caches across requests. */
export function tabResolver(templates: ReadonlyMap<string, BuilderDoc> | null, excluded: ReadonlySet<string> = new Set(), page?: BuilderDoc): TabResolver {
  const cache = new Map<string, BuilderDoc | undefined>()
  const costs = new Map<string, number>()
  const lookup = (id: string) => isBlankTabKey(id) ? blankTabDoc(blankShape(id)) : templates?.get(id)
  const resolve: TabResolver = (id, depth, menu = false) => {
    if (!id || depth >= 3) return
    const key = cacheKey(id, depth, menu)
    if (cache.has(key)) return cache.get(key)
    let remaining = 1000
    const path = new Set<string>()
    const valid = (ref: string, level: number, insideMenu: boolean): boolean => {
      if (level > 3 || path.has(ref) || excluded.has(ref) || --remaining < 0) return false
      const doc = lookup(ref)
      if (!canUseTabTemplate(doc)) return false
      path.add(ref)
      for (const section of doc.sections) for (const column of section.columns) for (const widget of column.widgets) {
        if (--remaining < 0) return false
        if (insideMenu && widget.type === 'nav') return false
        for (const { id, extra } of references(widget)) {
          remaining -= extra
          if (!valid(id, level + 1, insideMenu || widget.type === 'nav')) return false
        }
      }
      path.delete(ref)
      return true
    }
    const result = valid(id, depth + 1, menu) ? lookup(id) : undefined
    if (result) costs.set(key, 1000 - remaining)
    cache.set(key, result)
    return result
  }
  if (page) {
    // Charge all occurrences, including repeated legacy wrappers. A nested tab is
    // already included in its outer design's cost. Decide once before fetching data.
    let remaining = 1000
    let level = new Map([[page, 1]])
    for (let depth = 0; depth < 3 && level.size; depth++) {
      const next = new Map<BuilderDoc, number>()
      for (const [doc, count] of level) {
        for (const section of doc.sections) for (const column of section.columns) for (const widget of column.widgets) {
          for (const { id, extra } of references(widget)) {
            if (widget.type === 'tabs' || widget.type === 'nav') {
              const menu = widget.type === 'nav'
              if (!resolve(id, depth, menu)) continue
              const key = cacheKey(id, depth, menu)
              const cost = (costs.get(key)! + extra) * count
              if (cost > remaining) cache.set(key, undefined)
              else remaining -= cost
            } else {
              const child = templates?.get(id)
              if (child) next.set(child, (next.get(child) || 0) + count)
            }
          }
        }
      }
      level = next
    }
  }
  return resolve
}

/** Only direct references introduce this boundary. Legacy blocks keep their existing behavior. */
export function tabReferences(doc: BuilderDoc, type: 'tabs' | 'nav' = 'tabs') {
  return doc.sections.flatMap(section => section.columns.flatMap(column =>
    column.widgets.flatMap(widget => widget.type === type ? linkedTemplates(widget) : [])))
}

export function retiredTemplates(entries: readonly { id: string; kind?: string }[]) {
  return new Set(entries.filter(entry => entry.kind === 'post').map(entry => entry.id))
}
