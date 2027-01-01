import { BUILDER_ITEM_TEXT_LIMIT, cloneSections, tabBlocks, validateBuilderDoc, type BuilderDoc, type JsonItem } from './builder'
import { blankTabDoc, canUseTabTemplate, tabRows } from './builder-embeds'
import { projectTab, withTabCopy } from './builder-tab-copy'
import { withTabImages } from './builder-tab-images'
import { TAB_FLOW_LIMIT, withTabFlows } from './builder-tab-flow'
import { TAB_BLOCK_TYPES, TAB_BLOCK_LIMIT, withTabBlocks, type TabBlock } from './builder-tab-blocks'
import { TAB_SECTION_LIMIT, panelColumn, withPanelSections, type PanelSection } from './builder-tab-canvas'
import { withTabParents } from './builder-tab-parents'
import { withTabLinks, withTabOrder } from './builder-tab-layout'
import type { ColumnLayout } from './builder-layout'

export function clearTabDesign(item: JsonItem) {
  const content = withTabImages(withTabCopy(item, new Map()), new Map())
  const ordered = withTabOrder(withTabLinks(content, new Map()), [])
  const next = withTabBlocks(withTabParents(withTabFlows(ordered, new Map()), new Map()), [])
  delete next.templateId
  return withPanelSections(next)
}

/** Materialize the same rows, moves, order and flows that visitors see.
 * A library entry owns new identities and no panel or page metadata. */
export function standaloneTemplate(item: JsonItem) {
  const [row] = tabRows(JSON.stringify([{ ...item, title: 'Panel' }]))
  if (!row?.canvas || !row.blocks.length) throw new Error('Invalid or empty panel')
  const design = projectTab(blankTabDoc(row.canvas), row)
  const count = design.sections.reduce((total, section) =>
    total + section.columns.reduce((n, column) => n + column.widgets.length, 0), 0)
  if (count !== row.blocks.length) throw new Error('Incomplete panel')
  return validateBuilderDoc({ ...design, sections: cloneSections(design.sections) }, 'submission')
}

// Compare normalized documents with only generated node identities removed.
// New fields unsupported by panels must also fail this round trip.
function appearance(doc: BuilderDoc) {
  return JSON.stringify({ ...doc, sections: doc.sections.map(section => ({
    ...section, id: '', columns: section.columns.map(column => ({
      ...column, id: '', widgets: column.widgets.map(widget => ({ ...widget, id: '' })),
    })),
  })) })
}

/** Detach the displayed template in one edit, or leave its reference intact. */
export function detachTabTemplate(item: JsonItem, template: BuilderDoc): JsonItem | null {
  if (!item.templateId || !canUseTabTemplate(template) || template.sections.length > TAB_SECTION_LIMIT) return null
  try {
    const [row] = tabRows(JSON.stringify([{ ...item, title: 'Panel' }]))
    if (!row?.templateId) return null
    const design = validateBuilderDoc(projectTab(template, row), 'submission')
    const blocks: TabBlock[] = []
    const flows = new Map<string, ColumnLayout>()
    const rows: PanelSection[] = []
    for (const { style, columns } of cloneSections(design.sections)) {
      const id = rows.length + 1
      rows.push({ id, columns: columns.length, widths: columns.map(c => Math.round(c.width * 10)),
        gap: style.gap ?? 'md', mobile: style.reverseM ? 'reverse' : style.stackM ?? 'stack',
        padding: style.paddingY, tone: style.tone, valign: style.valign, bg: style.bg })
      for (const [index, column] of columns.entries()) {
        const columnId = panelColumn(index + 1, id)
        if (column.layout) flows.set(columnId, column.layout)
        for (const widget of column.widgets) {
          const type = TAB_BLOCK_TYPES.find(value => value === widget.type)
          if (!type || blocks.length >= TAB_BLOCK_LIMIT) return null
          blocks.push({ columnId, widget: { ...widget, type, id: 'local-' + widget.id } })
        }
      }
    }
    const inherited = template.sections.flatMap(s => s.columns).reduce((n, c) => n + c.widgets.length, 0)
    if (blocks.length !== inherited + tabBlocks(item).length || flows.size > TAB_FLOW_LIMIT) return null
    const canvas = withPanelSections(clearTabDesign(item), rows)
    const next = withTabBlocks(withTabFlows(canvas, flows), blocks)
    if (Object.values(next).some(value => value.length > BUILDER_ITEM_TEXT_LIMIT)) return null
    return appearance(standaloneTemplate(next)) === appearance(design) ? next : null
  } catch {
    return null
  }
}
