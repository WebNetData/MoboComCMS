import { panelColumn, panelColumns, tabCanvas, withPanelSections, type PanelSection } from './builder-tab-canvas'
import { equalWidths } from './builder-tracks'
import { tabBlockStyle } from './builder-tab-style'
import { tabFlows, withTabFlows } from './builder-tab-flow'
import type { BuilderDoc, BuilderWidget, JsonItem, WidgetType } from './builder'
import { MAX_COLUMN_WIDGETS, MAX_DOCUMENT_WIDGETS } from './builder-layout'
import { tabOrder, withTabOrder } from './builder-tab-layout'
import { tabParents, withTabParents } from './builder-tab-parents'

// Leaf blocks only. No code, slots, template references or independent queries.
export const TAB_BLOCK_TYPES = [
  'heading', 'text', 'image', 'button', 'hero', 'cta', 'icon-box', 'flip-box',
  'animated-headline', 'marquee', 'alert', 'rating', 'divider', 'spacer',
  'counters', 'progress', 'countdown', 'steps', 'timeline', 'comparison',
  'before-after', 'testimonials', 'team', 'logos', 'gallery', 'filter-gallery', 'carousel',
  'list', 'pricing', 'social', 'stats', 'faq',
] as const satisfies readonly WidgetType[]
export type TabBlockType = typeof TAB_BLOCK_TYPES[number]
// Keep only displayed fields, including the explicit media and link slots.
export const PANEL_ROW_FIELDS: Partial<Record<TabBlockType, readonly string[]>> = {
  list: ['icon', 'title', 'titleEn', 'text', 'textEn', 'href'],
  pricing: ['title', 'titleEn', 'price', 'priceEn', 'period', 'periodEn', 'features', 'featuresEn',
    'label', 'labelEn', 'href', 'featured'],
  social: ['network', 'href'],
  stats: ['value', 'label', 'labelEn'],
  faq: ['q', 'qEn', 'a', 'aEn'],
  steps: ['title', 'text'],
  timeline: ['date', 'title', 'text'],
  comparison: ['feature', 'v1', 'v2', 'v3', 'v4'],
  testimonials: ['quote', 'quoteEn', 'name', 'role', 'roleEn', 'avatar'],
  team: ['name', 'role', 'text', 'photo', 'href'],
  logos: ['src', 'alt', 'href'],
  gallery: ['src', 'alt', 'photoFocus', 'maskUse'],
  'filter-gallery': ['src', 'alt', 'photoFocus', 'maskUse', 'title', 'titleEn', 'group', 'groupEn'],
  carousel: ['src', 'alt', 'photoFocus', 'maskUse', 'title', 'titleEn', 'href'],
}
export type TabBlock = { columnId: string; widget: BuilderWidget & { type: TabBlockType } }
export const TAB_BLOCK_LIMIT = 8
const PART_SIZE = 600
const PARTS = 20
const PART_KEY = /^tabBlock\d+p\d+$/

// Preserve the flat, bounded string fields of an item, including on older
// servers. Parsing is separate from validation so an editor can keep spaces
// and half-entered URLs while typing.
export function readTabBlocks(row: JsonItem, normalize: (block: TabBlock) => TabBlock) {
  const result: TabBlock[] = []
  const columns = tabCanvas(row)?.flatMap(panelColumns)
  if ((!row.templateId && !columns) || !row.tabBlock0p0) return result
  const ids = new Set<string>()
  for (let i = 0; i < TAB_BLOCK_LIMIT; i++) {
    let raw = ''
    for (let part = 0; part < PARTS; part++) {
      const value = row['tabBlock' + i + 'p' + part]
      if (typeof value !== 'string' || !value || value.length > PART_SIZE) break
      raw += value
    }
    if (!raw) break
    const block = JSON.parse(raw)
    const widget = block?.widget
    if (typeof block?.columnId !== 'string' || !/^[\w-]{1,64}$/.test(block.columnId)
      || typeof widget?.id !== 'string' || !/^local-[\w-]{1,58}$/.test(widget.id)
      || ids.has(widget.id) || !TAB_BLOCK_TYPES.includes(widget.type)
      || !widget.props || typeof widget.props !== 'object' || Array.isArray(widget.props)
      || Object.values(widget.props).some(value => typeof value !== 'string')) throw new Error('Invalid panel block')
    ids.add(widget.id)
    if (columns && !columns.includes(block.columnId)) {
      throw new Error('Invalid panel column')
    }
    const { id, type, props, style } = widget
    const adv = tabBlockStyle(widget.adv)
    result.push(normalize({ columnId: block.columnId, widget: { id, type, props, style, ...(adv && { adv }) } }))
  }
  return result
}

export function withTabBlocks(row: JsonItem, blocks: readonly TabBlock[]) {
  const next = { ...row }
  for (const key of Object.keys(next)) if (PART_KEY.test(key)) delete next[key]
  if (blocks.length > TAB_BLOCK_LIMIT) throw new Error('Too many panel blocks')
  blocks.forEach((block, i) => {
    const raw = JSON.stringify(block)
    if (raw.length > PARTS * PART_SIZE) throw new Error('Panel block too large')
    for (let pos = 0; pos < raw.length; pos += PART_SIZE) {
      next['tabBlock' + i + 'p' + pos / PART_SIZE] = raw.slice(pos, pos + PART_SIZE)
    }
  })
  return next
}

function rehome(row: JsonItem, rows: PanelSection[], fallback: string) {
  const kept = new Set(rows.flatMap(panelColumns))
  const flows = tabFlows(row)
  for (const key of flows.keys()) if (!kept.has(key)) flows.delete(key)
  const moves = tabParents(row)
  const parents = new Map<string, string>()
  const blocks = readTabBlocks(row, ({ columnId, widget }) => {
    const suffix = ':' + widget.type + ':' + widget.id
    const target = moves.get(columnId + suffix)?.split(':')[0] || columnId
    const origin = kept.has(columnId) ? columnId : fallback
    const dest = kept.has(target) ? target : fallback
    if (dest !== origin) parents.set(origin + suffix, dest + ':')
    return { columnId: origin, widget }
  })
  const resized = withPanelSections(row, rows)
  return withTabBlocks(withTabParents(withTabFlows(resized, flows), parents), blocks)
}

export function resizeTabCanvas(row: JsonItem, count: number, id = 1) {
  const rows = tabCanvas(row)
  const current = rows?.find(r => r.id === id)
  if (!rows || !current || current.columns === count || !Number.isInteger(count) || count < 1 || count > 4) return row
  const before = current.columns
  current.columns = count
  current.widths = equalWidths(count)
  if (count === 1) {
    current.gap = 'md'
    current.mobile = 'stack'
  }
  return count > before ? withPanelSections(row, rows) : rehome(row, rows, panelColumn(count, id))
}

export function removePanelSection(row: JsonItem, id: number) {
  const rows = tabCanvas(row)
  if (!rows || rows.length < 2) return row
  const at = rows.findIndex(r => r.id === id)
  if (at < 0) return row
  rows.splice(at, 1)
  const neighbor = rows[at - 1] ?? rows[0]
  return rehome(row, rows, panelColumn(at ? neighbor.columns : 1, neighbor.id))
}

export function movePanelBlock(row: JsonItem, id: string, columnId: string) {
  const rows = tabCanvas(row)
  if (!rows?.flatMap(panelColumns).includes(columnId)) return row
  const blocks = readTabBlocks(row, block => block)
  const block = blocks.find(b => b.widget.id === id)
  if (!block) return row
  block.columnId = columnId
  const parents = tabParents(row)
  for (const key of parents.keys()) if (key.endsWith(':' + id)) parents.delete(key)
  const clean = withTabOrder(row, tabOrder(row).filter(key => key !== id))
  return withTabBlocks(withTabParents(clean, parents), blocks)
}

export function removeTabBlock(row: JsonItem, blocks: TabBlock[], id: string) {
  const parents = tabParents(row)
  for (const key of parents.keys()) if (key.endsWith(':' + id)) parents.delete(key)
  const ordered = withTabOrder(row, tabOrder(row).filter(key => key !== id))
  return withTabBlocks(withTabParents(ordered, parents), blocks.filter(b => b.widget.id !== id))
}

export function insertTabBlocks(doc: BuilderDoc, blocks: readonly TabBlock[]) {
  if (!blocks.length) return doc
  const used = new Set(doc.sections.flatMap(s => s.columns.flatMap(c => c.widgets.map(w => w.id))))
  let remaining = MAX_DOCUMENT_WIDGETS - used.size
  return { ...doc, sections: doc.sections.map(section => ({
    ...section, columns: section.columns.map(column => {
      const added: BuilderWidget[] = []
      for (const { columnId, widget } of blocks) {
        if (remaining <= 0 || column.widgets.length + added.length >= MAX_COLUMN_WIDGETS) break
        if (columnId !== column.id || used.has(widget.id)) continue
        added.push(widget)
        used.add(widget.id)
        remaining--
      }
      return added.length ? { ...column, widgets: [...column.widgets, ...added] } : column
    }),
  })) }
}
