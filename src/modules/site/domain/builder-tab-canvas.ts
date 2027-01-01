import type { BuilderDoc, JsonItem } from './builder'
import { COLUMN_GAPS } from './builder-layout'
import { equalWidths, validWidths } from './builder-tracks'

export const BLANK_PANEL = '@blank'
export const panelColumn = (index: number) => 'panel-' + index

export function blankColumns(row: JsonItem) {
  return !row.templateId && typeof row.tabColumns === 'string' && /^[1-4]$/.test(row.tabColumns) ? Number(row.tabColumns) : 0
}

export function tabCanvas(row: JsonItem) {
  const columns = blankColumns(row)
  if (!columns) return
  const widths = typeof row.tabWidths === 'string' && /^\d{1,3}(,\d{1,3}){1,3}$/.test(row.tabWidths)
    ? row.tabWidths.split(',').map(Number) : []
  const gap = COLUMN_GAPS.find(value => value === row.tabGap) ?? 'md'
  const mobile = row.tabMobile === 'reverse' || row.tabMobile === 'keep' ? row.tabMobile : 'stack'
  return { columns, widths: validWidths(widths, columns) ? widths : equalWidths(columns), gap, mobile }
}

export function normalizeTabCanvas(row: JsonItem) {
  const canvas = tabCanvas(row)
  const next = { ...row }
  delete next.tabColumns
  delete next.tabWidths
  delete next.tabGap
  delete next.tabMobile
  if (canvas) {
    next.tabColumns = String(canvas.columns)
    if (canvas.columns > 1) {
      if (canvas.widths.join() !== equalWidths(canvas.columns).join()) next.tabWidths = canvas.widths.join()
      if (canvas.gap !== 'md') next.tabGap = canvas.gap
      if (canvas.mobile !== 'stack') next.tabMobile = canvas.mobile
    }
  }
  return next
}

export function applyTabCanvas(doc: BuilderDoc, canvas: ReturnType<typeof tabCanvas>) {
  if (!canvas) return doc
  const { widths, gap, mobile } = canvas
  return { ...doc, sections: doc.sections.map(section => ({
    ...section, style: { ...section.style, gap, stackM: mobile === 'keep' ? 'keep' as const : 'stack' as const, reverseM: mobile === 'reverse' },
    columns: section.columns.map((column, index) => ({ ...column, width: widths[index] / 10 })),
  })) }
}
