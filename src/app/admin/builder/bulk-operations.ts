import { GRID_BREAKPOINT_DEFAULTS, viewportLimits, type ViewportLimits } from '@/modules/site/domain/grid-breakpoints'
import { validateStyleRanges, validateWidthVisibility, type StyleRange, type WidthVisibility } from '@/modules/site/domain/builder-style-ranges'
import { removeEntry, sequenceEdits, type SequenceOptions } from './motion-sequence'
import { wrapWidget } from './container-edits'
import { cloneSections, isSlotWidget, validateBuilderDoc, type BuilderColumn, type BuilderDoc, type BuilderWidget } from '@/modules/site/domain/builder'
import { compactContainers } from '@/modules/site/domain/builder-layout'
import { detachStyle, linkStyle, inheritStyleFields, linkedOverrides, STARTER_STYLES, type LinkedStyle } from '@/modules/site/domain/builder-linked-styles'
import { SHARED_GROUPS, type SharedField, transferableStyle, validateAdvancedStyle, type AdvancedStyle } from '@/modules/site/domain/builder-style'

export type BulkDestination = { sectionId: string; columnId: string }
export type BulkAction =
  | { kind: 'sequence'; options: SequenceOptions }
  | { kind: 'remove-entry' }
  | { kind: 'duplicate' }
  | { kind: 'group'; name: string }
  | { kind: 'align'; align: BuilderWidget['style']['align'] }
  | { kind: 'style-breakpoints'; limits?: ViewportLimits }
  | { kind: 'style-ranges'; ranges?: StyleRange[] }
  | { kind: 'width-visibility'; value?: WidthVisibility }
  | { kind: 'kit-breakpoints'; follow: boolean }
  | { kind: 'inherit-style'; fields: SharedField[]; styles: readonly LinkedStyle[] }
  | { kind: 'link-style'; target: string; styles: readonly LinkedStyle[] }
  | { kind: 'detach-style'; styles: readonly LinkedStyle[] }
  | { kind: 'style'; style: AdvancedStyle }
  | { kind: 'move'; target: BulkDestination }

export function bulkWidgetIds(doc: BuilderDoc | null) {
  const ids = new Set<string>()
  if (doc?.mode !== 'builder') return ids
  for (const section of doc.sections) for (const column of section.columns) for (const widget of column.widgets) {
    if (widget.type !== 'dashboard-part' && !isSlotWidget(widget.type)) ids.add(widget.id)
  }
  return ids
}

function styleLookup(styles: readonly LinkedStyle[]) {
  return new Map([...STARTER_STYLES, ...styles].map(style => [style.id, style]))
}

/** Missing links may become available again. Preserve them until their source can be read. */
function styleLinks(styles: readonly LinkedStyle[], targetId?: string) {
  const sources = styleLookup(styles)
  const target = targetId ? sources.get(targetId) : undefined
  function eligibility({ adv }: BuilderWidget) {
    const current = adv?.linkedStyle ? sources.get(adv.linkedStyle) : undefined
    const missing = !!adv?.linkedStyle && !current
    const link = !missing && target && !target.archived && target.id !== current?.id ? target : undefined
    return { missing, current, link }
  }
  return { eligibility, available: !!target && !target.archived }
}

export function styleLinkSummary(blocks: readonly BuilderWidget[], styles: readonly LinkedStyle[], target: string) {
  const { eligibility } = styleLinks(styles, target)
  const result = { link: 0, detach: 0, missing: 0 }
  for (const block of blocks) {
    const { missing, current, link } = eligibility(block)
    if (missing) result.missing++
    if (current) result.detach++
    if (link) result.link++
  }
  return result
}

export function inheritanceSummary(blocks: readonly BuilderWidget[], styles: readonly LinkedStyle[]) {
  const sources = styleLookup(styles)
  const affected = new Map<SharedField, Set<string>>()
  let independent = 0, missing = 0
  for (const { id, adv } of blocks) {
    if (!adv?.linkedStyle) { independent++; continue }
    const source = sources.get(adv.linkedStyle)
    if (!source) { missing++; continue }
    for (const field of linkedOverrides(adv, source)) {
      const ids = affected.get(field) ?? new Set<string>()
      ids.add(id)
      affected.set(field, ids)
    }
  }
  const counts = new Map<SharedField, number>()
  for (const [field] of SHARED_GROUPS) {
    const ids = affected.get(field)
    if (ids) counts.set(field, ids.size)
  }
  return { counts, missing, independent, affected }
}

/** Preserve unchanged branches so the editor can ignore no-op batches. */
function mapColumns(doc: BuilderDoc, change: (column: BuilderColumn, sectionId: string) => BuilderColumn) {
  const sections = doc.sections.map(section => {
    const columns = section.columns.map(column => change(column, section.id))
    return columns.some((column, i) => column !== section.columns[i]) ? { ...section, columns } : section
  })
  return sections.some((section, i) => section !== doc.sections[i]) ? { ...doc, sections } : doc
}

function mapWidgets(doc: BuilderDoc, selected: ReadonlySet<string>, change: (widget: BuilderWidget) => BuilderWidget) {
  return mapColumns(doc, column => {
    const widgets = column.widgets.map(widget => selected.has(widget.id) ? change(widget) : widget)
    return widgets.some((widget, i) => widget !== column.widgets[i]) ? { ...column, widgets } : column
  })
}

type BulkResult = { doc: BuilderDoc; selection: ReadonlySet<string> }
type BulkError = { error: 'empty' | 'stale' | 'target' | 'limits' | 'parent' }

function replaceRanges<K extends 'styleRanges' | 'widthVisibility'>(
  doc: BuilderDoc, selection: ReadonlySet<string>, key: K, value: AdvancedStyle[K],
) {
  const signature = JSON.stringify(value)
  const next = mapWidgets(doc, selection, widget => {
    if (JSON.stringify(widget.adv?.[key]) === signature) return widget
    const adv: AdvancedStyle = { ...widget.adv }
    if (value) adv[key] = structuredClone(value)
    else delete adv[key]
    return { ...widget, adv: Object.keys(adv).length ? adv : undefined }
  })
  return next === doc ? { doc, selection } : validatedBatch(next, selection)
}

export function applyBulkAction(doc: BuilderDoc, selection: ReadonlySet<string>, action: BulkAction): BulkResult | BulkError {
  if (!selection.size) return { error: 'empty' }
  const eligible = bulkWidgetIds(doc)
  if ([...selection].some(id => !eligible.has(id))) return { error: 'stale' }
  return performBulkAction(doc, selection, action)
}

function performBulkAction(doc: BuilderDoc, selection: ReadonlySet<string>, action: BulkAction): BulkResult | BulkError {
  switch (action.kind) {
    case 'sequence':
    case 'remove-entry': {
      const change = action.kind === 'remove-entry' ? removeEntry : sequenceEdits(doc, selection, action.options)
      const next = mapWidgets(doc, selection, change)
      return next === doc ? { doc, selection } : validatedBatch(next, selection)
    }
    case 'align':
      return {
        selection,
        doc: mapWidgets(doc, selection, widget => widget.style.align === action.align ? widget : { ...widget, style: { ...widget.style, align: action.align } }),
      }
    case 'link-style':
    case 'detach-style': {
      const attach = action.kind === 'link-style'
      const { eligibility, available } = styleLinks(action.styles, attach ? action.target : undefined)
      if (attach && !available) return { error: 'stale' }
      const next = mapWidgets(doc, selection, widget => {
        const { current, link } = eligibility(widget)
        if (attach) return link ? { ...widget, adv: linkStyle(widget.adv, link) } : widget
        return current && widget.adv ? { ...widget, adv: detachStyle(widget.adv, current) } : widget
      })
      return next === doc ? { doc, selection } : validatedBatch(next, selection)
    }
    case 'inherit-style': {
      const fields = new Set(action.fields)
      if (!fields.size || [...fields].some(field => !SHARED_GROUPS.some(group => group[0] === field))) return { error: 'limits' }
      const sources = styleLookup(action.styles)
      const next = mapWidgets(doc, selection, widget => {
        const local = widget.adv
        if (!local?.linkedStyle || !sources.has(local.linkedStyle)) return widget
        const adv = inheritStyleFields(local, fields)
        return adv === local ? widget : { ...widget, adv }
      })
      return next === doc ? { doc, selection } : validatedBatch(next, selection)
    }
    case 'kit-breakpoints':
      return {
        selection,
        doc: mapWidgets(doc, selection, widget => {
          if (!!widget.adv?.kitBreakpoints === action.follow) return widget
          const adv = { ...widget.adv }
          if (action.follow) adv.kitBreakpoints = true
          else delete adv.kitBreakpoints
          return { ...widget, adv: Object.keys(adv).length ? adv : undefined }
        }),
      }
    case 'style-ranges': {
      const ranges = validateStyleRanges(action.ranges)
      // Never turn a partially invalid replacement into a reset.
      if (action.ranges !== undefined && (!ranges || ranges.length !== action.ranges.length)) return { error: 'limits' }
      return replaceRanges(doc, selection, 'styleRanges', ranges)
    }
    case 'width-visibility': {
      const rule = validateWidthVisibility(action.value)
      if (action.value !== undefined && !rule) return { error: 'limits' }
      return replaceRanges(doc, selection, 'widthVisibility', rule)
    }
    case 'style-breakpoints': {
      const limits = viewportLimits(action.limits)
      if (action.limits && !limits && (action.limits.mobile !== GRID_BREAKPOINT_DEFAULTS.mobile
        || action.limits.tablet !== GRID_BREAKPOINT_DEFAULTS.tablet)) return { error: 'limits' }
      return {
        selection,
        doc: mapWidgets(doc, selection, widget => {
          const old = widget.adv?.styleBreakpoints
          if (!widget.adv?.kitBreakpoints && old?.mobile === limits?.mobile && old?.tablet === limits?.tablet) return widget
          const adv = { ...widget.adv }
          delete adv.kitBreakpoints
          if (limits) adv.styleBreakpoints = limits
          else delete adv.styleBreakpoints
          return { ...widget, adv: Object.keys(adv).length ? adv : undefined }
        }),
      }
    }
    case 'style':
      return {
        selection,
        doc: mapWidgets(doc, selection, widget => {
          const adv = transferableStyle(action.style, widget.adv)
          return !adv || JSON.stringify(adv) === JSON.stringify(validateAdvancedStyle(widget.adv)) ? widget : { ...widget, adv }
        }),
      }
    case 'group': {
      const owner = doc.sections.flatMap(section => section.columns).find(col => col.widgets.some(w => selection.has(w.id)))
      const members = owner?.widgets.filter(w => selection.has(w.id)) || []
      if (!owner || members.length !== selection.size || members.some(w => w.containerId !== members[0].containerId)) return { error: 'parent' }
      const wrapped = wrapWidget(owner, members[0], action.name)
      if (wrapped === owner) return { error: 'limits' }
      const containerId = wrapped.widgets.find(w => w.id === members[0].id)!.containerId
      const widgets = wrapped.widgets.map(w => selection.has(w.id) ? { ...w, containerId } : w)
      const next = mapColumns(doc, col => col === owner ? compactContainers({ ...wrapped, widgets }) : col)
      return validatedBatch(next, selection)
    }
    case 'duplicate':
      return duplicateWidgets(doc, selection)
    case 'move':
      return moveWidgets(doc, selection, action.target)
  }
}

function duplicateWidgets(doc: BuilderDoc, selection: ReadonlySet<string>): BulkResult | BulkError {
  const copied = new Set<string>()
  const next = mapColumns(doc, (column, sectionId) => {
    const widgets = column.widgets.filter(widget => selection.has(widget.id))
    if (!widgets.length) return column
    const section = doc.sections.find(item => item.id === sectionId)!
    const [cloned] = cloneSections([{ ...section, columns: [{ ...column, widgets }] }], 'layers')
    const copies = cloned.columns[0].widgets
    const byId = new Map(widgets.map((widget, i) => [widget.id, copies[i]]))
    return {
      ...column,
      widgets: column.widgets.flatMap(widget => {
        const copy = byId.get(widget.id)
        if (!copy) return [widget]
        copied.add(copy.id)
        return [widget, copy]
      }),
    }
  })
  return validatedBatch(next, copied)
}

function moveWidgets(doc: BuilderDoc, selection: ReadonlySet<string>, target: BulkDestination): BulkResult | BulkError {
  const destination = doc.sections.find(section => section.id === target.sectionId)?.columns.find(column => column.id === target.columnId)
  if (!destination) return { error: 'target' }
  const ordered = doc.sections.flatMap(section => section.columns.flatMap(column => column.widgets
    .filter(widget => selection.has(widget.id))
    .map(widget => {
      if (column === destination || !widget.containerId) return widget
      const { containerId: _sourceContainer, ...moved } = widget
      return moved
    })))
  const next = mapColumns(doc, column => {
    const kept = column.widgets.filter(widget => !selection.has(widget.id))
    const widgets = column === destination ? [...kept, ...ordered] : kept
    return widgets.length === column.widgets.length && widgets.every((widget, i) => widget === column.widgets[i])
      ? column : compactContainers({ ...column, widgets })
  })
  return validatedBatch(next, selection)
}

function validatedBatch(doc: BuilderDoc, selection: ReadonlySet<string>): BulkResult | BulkError {
  try {
    validateBuilderDoc(doc)
    return { doc, selection }
  } catch {
    return { error: 'limits' }
  }
}
