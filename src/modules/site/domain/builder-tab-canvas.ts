import type { BuilderDoc, BuilderSectionStyle, JsonItem } from './builder'
import { COLUMN_ALIGNS, COLUMN_GAPS } from './builder-layout'
import { equalWidths, validWidths } from './builder-tracks'

export const BLANK_PANEL = '@blank'
export const TAB_SECTION_LIMIT = 8

// Keep every address seven characters so moving a block at its size limit
// never expands its serialized record. The first row keeps its legacy IDs.
export const panelColumn = (index: number, id = 1) => id === 1 ? 'panel-' + index : 'row-' + id + '-' + index
export type PanelSection = {
  id: number
  columns: number
  widths: number[]
  gap: typeof COLUMN_GAPS[number]
  mobile: 'keep' | 'reverse' | 'stack'
  padding: number
  tone: BuilderSectionStyle['tone']
  valign: BuilderSectionStyle['valign']
  bg: string
}

export function panelColumns(section: Pick<PanelSection, 'columns' | 'id'>) {
  return Array.from({ length: section.columns }, (_, i) => panelColumn(i + 1, section.id))
}

function section(id: number, columns: number, widths?: unknown, gap?: unknown, mobile?: unknown, padding?: unknown,
  tone?: unknown, valign?: unknown, bg?: unknown): PanelSection {
  return {
    id, columns, widths: validWidths(widths, columns) ? widths : equalWidths(columns),
    gap: columns > 1 ? COLUMN_GAPS.find(value => value === gap) ?? 'md' : 'md',
    mobile: columns > 1 && (mobile === 'reverse' || mobile === 'keep') ? mobile : 'stack',
    tone: tone === 'dark' || tone === 'light' || tone === 'accent' ? tone : 'none',
    valign: COLUMN_ALIGNS.find(value => value === valign) ?? 'start',
    bg: typeof bg === 'string' && /^#[0-9a-fA-F]{6}$/.test(bg) ? bg : '',
    padding: typeof padding === 'number' && Number.isInteger(padding) && padding >= 0 && padding <= 96 ? padding : 0,
  }
}

// A single legacy row keeps its flat fields. Multiple rows use compact
// tuples so the entire layout fits in one bounded item field.
export function tabCanvas(row: JsonItem): PanelSection[] | undefined {
  if (row.templateId) return
  if (row.tabSections) {
    if (typeof row.tabSections !== 'string' || row.tabSections.length > 600) return
    let raw: unknown
    try { raw = JSON.parse(row.tabSections) } catch { return }
    if (!Array.isArray(raw) || !raw.length || raw.length > TAB_SECTION_LIMIT) return
    const ids = new Set<number>()
    const sections: PanelSection[] = []
    for (const entry of raw) {
      if (!Array.isArray(entry) || (entry.length !== 6 && entry.length !== 9)) return
      const [id, columns, widths, gap, mobile, padding, tone, valign, bg] = entry
      if (!Number.isInteger(id) || id < 1 || id > TAB_SECTION_LIMIT || ids.has(id)
        || !Number.isInteger(columns) || columns < 1 || columns > 4) return
      ids.add(id)
      sections.push(section(id, columns, widths, gap, mobile, padding, tone, valign, bg))
    }
    return sections
  }
  if (typeof row.tabColumns !== 'string' || !/^[1-4]$/.test(row.tabColumns)) return
  const widths = typeof row.tabWidths === 'string' && /^\d{1,3}(,\d{1,3}){1,3}$/.test(row.tabWidths)
    ? row.tabWidths.split(',').map(Number) : []
  return [section(1, Number(row.tabColumns), widths, row.tabGap, row.tabMobile)]
}

export function blankColumns(row: JsonItem) {
  return tabCanvas(row)?.[0].columns ?? 0
}

function hasAppearance(row: PanelSection) {
  return row.tone !== 'none' || row.valign !== 'start' || !!row.bg
}

export function withPanelSections(row: JsonItem, rows: PanelSection[] = []) {
  const next = { ...row }
  delete next.tabSections
  delete next.tabColumns
  delete next.tabWidths
  delete next.tabGap
  delete next.tabMobile
  if (!rows.length) return next
  const first = rows[0]
  if (rows.length === 1 && first.id === 1 && !first.padding && !hasAppearance(first)) {
    next.tabColumns = String(first.columns)
    if (first.widths.join() !== equalWidths(first.columns).join()) next.tabWidths = first.widths.join()
    if (first.gap !== 'md') next.tabGap = first.gap
    if (first.mobile !== 'stack') next.tabMobile = first.mobile
  } else {
    next.tabSections = JSON.stringify(rows.map(r => [r.id, r.columns, r.widths, r.gap, r.mobile, r.padding,
      ...(hasAppearance(r) ? [r.tone, r.valign, r.bg] : [])]))
  }
  return next
}

export function normalizeTabCanvas(row: JsonItem) {
  const rows = tabCanvas(row)
  if (row.tabSections && !row.templateId && !rows) throw new Error('Invalid panel rows')
  return withPanelSections(row, rows)
}

export function addPanelSection(row: JsonItem) {
  const rows = tabCanvas(row)
  if (!rows || rows.length >= TAB_SECTION_LIMIT) return row
  let id = 1
  while (rows.some(r => r.id === id)) id++
  return withPanelSections(row, [...rows, section(id, 1)])
}

export function movePanelSection(row: JsonItem, id: number, step: -1 | 1) {
  const rows = tabCanvas(row)
  if (!rows) return row
  const at = rows.findIndex(r => r.id === id)
  if (at < 0 || !rows[at + step]) return row
  const [moved] = rows.splice(at, 1)
  rows.splice(at + step, 0, moved)
  return withPanelSections(row, rows)
}

export function applyTabCanvas(doc: BuilderDoc, canvas?: PanelSection[]) {
  if (!canvas) return doc
  return { ...doc, sections: doc.sections.map((section, i) => {
    const { widths, gap, mobile, padding, tone, valign, bg } = canvas[i]
    return {
      ...section, style: { ...section.style, paddingY: padding, gap, tone, valign, bg,
        stackM: mobile === 'keep' ? 'keep' as const : 'stack' as const, reverseM: mobile === 'reverse' },
      columns: section.columns.map((column, index) => ({ ...column, width: widths[index] / 10 })),
    }
  }) }
}
