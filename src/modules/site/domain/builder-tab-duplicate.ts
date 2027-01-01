import { BUILDER_ITEMS_LIMIT, type JsonItem } from './builder'
import { blankTabDoc } from './builder-embeds'
import { insertTabBlocks, readTabBlocks, TAB_BLOCK_LIMIT, withTabBlocks, type TabBlock } from './builder-tab-blocks'
import { panelColumns, tabCanvas, TAB_SECTION_LIMIT, withPanelSections } from './builder-tab-canvas'
import { TAB_FLOW_LIMIT, tabFlows, withTabFlows } from './builder-tab-flow'
import { orderedColumn, tabOrder } from './builder-tab-layout'
import { projectTabParents, tabParents } from './builder-tab-parents'

export type DuplicateFailure = 'rows' | 'blocks' | 'flows' | 'size' | 'invalid'

/** Capture displayed placement as the new row's own insertion order. The
 * copy must survive changes to the source's ranks and move overrides. */
export function duplicatePanelSection(item: JsonItem, id: number, room = BUILDER_ITEMS_LIMIT):
  DuplicateFailure | { next: JsonItem; row: number; firstBlock?: string } {
  const rows = tabCanvas(item)
  const source = rows?.find(r => r.id === id)
  if (!rows || !source) return 'invalid'
  if (rows.length >= TAB_SECTION_LIMIT) return 'rows'
  let row = 1
  while (rows.some(r => r.id === row)) row++
  const copy = { ...source, id: row }
  const targets = panelColumns(copy)
  const flows = tabFlows(item)
  const order = tabOrder(item)
  const moves = tabParents(item)
  let blocks: TabBlock[]
  try { blocks = readTabBlocks(item, block => block) } catch { return 'invalid' }
  const displayed = projectTabParents(insertTabBlocks(blankTabDoc(rows), blocks), moves)
  const index = rows.indexOf(source)
  const used = new Set([...blocks.map(b => b.widget.id), ...order, ...Array.from(moves.keys(), key => key.split(':')[2])])
  const originals = new Map(blocks.map(b => [b.widget.id, b]))
  const added: TabBlock[] = []
  let serial = 0
  for (const [i, column] of displayed.sections[index].columns.entries()) {
    const columnId = targets[i]
    const layout = flows.get(column.id)
    flows.delete(columnId)
    if (layout) flows.set(columnId, layout)
    for (const widget of orderedColumn(column, order)) {
      const original = originals.get(widget.id)
      if (!original) return 'invalid'
      let fresh: string
      do { fresh = 'local-' + (++serial).toString(36) } while (used.has(fresh))
      used.add(fresh)
      added.push({ columnId, widget: { ...original.widget, id: fresh } })
    }
  }
  if (blocks.length + added.length > TAB_BLOCK_LIMIT) return 'blocks'
  if (flows.size > TAB_FLOW_LIMIT) return 'flows'
  rows.splice(index + 1, 0, copy)
  const layout = withTabFlows(withPanelSections(item, rows), flows)
  try {
    const next = withTabBlocks(layout, [...blocks, ...added])
    const size = JSON.stringify(next).length
    if (size + 2 > BUILDER_ITEMS_LIMIT || size - JSON.stringify(item).length > room) return 'size'
    return { next, row, firstBlock: added[0]?.widget.id }
  } catch { return 'size' }
}
