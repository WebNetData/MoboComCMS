import { gridBreakpoints, type GridBreakpoints } from './grid-breakpoints'
import type { BuilderColumn, BuilderWidget } from './builder'
import { readWidths, type TrackWidths } from './builder-tracks'

export const COLUMN_ALIGNS = ['start', 'center', 'end', 'stretch'] as const
export const COLUMN_DIRS = ['column', 'row', 'grid'] as const
export const COLUMN_JUSTIFY = ['start', 'center', 'end', 'between'] as const
export const COLUMN_GAPS = ['md', 'none', 'sm', 'lg', 'xl'] as const
export type Tracks = { desktop: number; tablet: number; mobile: number }
export type GridStart = { row?: number; column?: number }
export type GridSpan = Tracks & {
  rows: number; rowsT?: number; rowsM?: number
  start?: Partial<Record<keyof Tracks, GridStart>>
}
export const GRID_LIMITS = { desktop: 12, tablet: 8, mobile: 4 } as const
export const MAX_GRID_START = 24
export const MAX_ROW_SPAN = 6
export type ColumnLayout = {
  dir: typeof COLUMN_DIRS[number]
  gap: typeof COLUMN_GAPS[number]
  justify: typeof COLUMN_JUSTIFY[number]
  align: typeof COLUMN_ALIGNS[number]
  wrap: boolean
  tracks?: Tracks
  widths?: TrackWidths
  breakpoints?: GridBreakpoints
}
export const CONTAINER_TONES = ['none', 'outline', 'soft', 'accent'] as const
export type LayoutContainer = {
  id: string
  name: string
  parentId?: string
  layout: ColumnLayout
  span?: GridSpan
  tone: typeof CONTAINER_TONES[number]
  inset: number
  radius: number
}
export const DEFAULT_LAYOUT: ColumnLayout = { dir: 'column', gap: 'md', justify: 'start', align: 'stretch', wrap: false }
export const DEFAULT_TRACKS: Tracks = { desktop: 3, tablet: 2, mobile: 1 }
export const DEFAULT_SPAN: GridSpan = { desktop: 1, tablet: 1, mobile: 1, rows: 1 }
export const MAX_DEPTH = 3
export const MAX_CONTAINERS = 12
export const MAX_COLUMN_WIDGETS = 12
export const MAX_DOCUMENT_WIDGETS = 200

const row = (value: unknown) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {}) as Record<string, unknown>
const choice = <T extends string>(raw: unknown, allowed: readonly T[], fallback: T) => allowed.includes(raw as T) ? raw as T : fallback
const size = (n: unknown, max: number, fallback: number, min = 1) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback
const tracks = (value: unknown, defaults: Tracks) => {
  const x = row(value)
  return { desktop: size(x.desktop, GRID_LIMITS.desktop, defaults.desktop), tablet: size(x.tablet, GRID_LIMITS.tablet, defaults.tablet), mobile: size(x.mobile, GRID_LIMITS.mobile, defaults.mobile) }
}

export function readSpan(value: unknown): { span?: GridSpan } {
  if (!value || typeof value !== 'object') return {}
  const raw = row(value)
  const span: GridSpan = { ...tracks(raw, DEFAULT_SPAN), rows: size(raw.rows, MAX_ROW_SPAN, 1) }
  for (const key of ['rowsT', 'rowsM'] as const) {
    const height = size(raw[key], MAX_ROW_SPAN, 0, 0)
    if (height) span[key] = height
  }
  const start = row(raw.start)
  for (const device of ['desktop', 'tablet', 'mobile'] as const) {
    const point = row(start[device])
    const line = size(point.row, MAX_GRID_START, 0, 0)
    const column = size(point.column, GRID_LIMITS[device], 0, 0)
    if (line || column) {
      span.start ??= {}
      span.start[device] = { ...(line && { row: line }), ...(column && { column }) }
    }
  }
  return { span }
}

export function gridRows(span: GridSpan, device: keyof Tracks) {
  if (device === 'mobile') return span.rowsM ?? span.rows
  if (device === 'tablet') return span.rowsT ?? span.rows
  return span.rows
}

export type GridPlacement = { row: number; column: number; rows: number; width: number }

/** Place only pinned siblings. The browser fills the rest in normal reading order. */
export function planGrid(spans: (GridSpan | undefined)[], tracks: Tracks, device: keyof Tracks) {
  const columns = tracks[device]
  // Up to 12 occupied tracks per row, scoped to this grid and breakpoint.
  const occupied: number[] = []
  return spans.map((span): GridPlacement | undefined => {
    const start = span?.start?.[device]
    if (!span || !start || (!start.row && !start.column)) return
    const width = Math.min(span[device], columns)
    const rows = gridRows(span, device)
    const last = columns - width + 1
    const fixed = start.column && Math.min(start.column, last)
    const limit = Math.max(start.row || 1, occupied.length)
    for (let line = start.row || 1; line <= limit; line++) {
      let taken = 0
      for (let y = line; y < line + rows; y++) taken |= occupied[y] || 0
      for (let column = fixed || 1; column <= (fixed || last); column++) {
        const mask = ((1 << width) - 1) << (column - 1)
        if (taken & mask) continue
        for (let y = line; y < line + rows; y++) occupied[y] = (occupied[y] || 0) | mask
        return { row: line, column, width, rows }
      }
    }
  })
}

export function readLayout(value: unknown): ColumnLayout {
  const x = row(value)
  const dir = choice(x.dir, COLUMN_DIRS, 'column')
  const counts = dir === 'grid' ? tracks(x.tracks, DEFAULT_TRACKS) : undefined
  const widths = counts && readWidths(x.widths, counts)
  const breakpoints = counts && gridBreakpoints(x.breakpoints)
  return {
    dir, gap: choice(x.gap, COLUMN_GAPS, 'md'), justify: choice(x.justify, COLUMN_JUSTIFY, 'start'),
    align: choice(x.align, COLUMN_ALIGNS, 'stretch'), wrap: x.wrap === true,
    ...(counts && { tracks: counts }), ...(widths && { widths }), ...(breakpoints && { breakpoints }),
  }
}

export function containerChain(groups: LayoutContainer[], id?: string): LayoutContainer[] {
  const chain: LayoutContainer[] = []
  while (id) {
    const group = groups.find(item => item.id === id)
    if (!group || chain.length >= MAX_DEPTH) throw new Error('Invalid container path')
    chain.unshift(group)
    id = group.parentId
  }
  return chain
}

/** Containers refer to existing widgets only. Content owners and permission checks still visit each widget exactly once. */
export function readContainers(value: unknown): LayoutContainer[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > MAX_CONTAINERS) throw new Error('Invalid container list')
  const ids = new Set<string>()
  const groups = value.map(item => {
    const x = row(item)
    const { id, parentId } = x
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id) || ids.has(id)) throw new Error('Invalid container ID')
    ids.add(id)
    if (parentId !== undefined && typeof parentId !== 'string') throw new Error('Invalid container parent')
    return {
      id, ...(parentId ? { parentId } : {}), name: typeof x.name === 'string' ? x.name.trim().slice(0, 60) : '',
      layout: readLayout(x.layout), ...readSpan(x.span), tone: choice(x.tone, CONTAINER_TONES, 'none'),
      inset: size(x.inset, 96, 0, 0), radius: size(x.radius, 64, 0, 0),
    }
  })
  for (const group of groups) containerChain(groups, group.id)
  return groups
}

export function protectedWidget(type: string) {
  return type === 'dashboard-part' || type === 'surface-content' || type === 'content' || type.startsWith('post-') || type.startsWith('product-')
}

export const hasOwner = (column: BuilderColumn) => column.widgets.some(widget => protectedWidget(widget.type))

export function canNest(type: string) {
  return !protectedWidget(type)
}

export type LayoutItem = { widget: BuilderWidget } | { group: LayoutContainer; children: LayoutItem[] }

export const gridItem = (item: LayoutItem) => 'widget' in item ? item.widget : item.group

/** Preserve reading order within each parent. A group occupies the position of its first member. */
export function layoutItems(column: BuilderColumn): LayoutItem[] {
  const roots: LayoutItem[] = []
  const children = new Map<string, LayoutItem[]>()
  for (const widget of column.widgets) {
    let level = roots
    for (const group of containerChain(column.containers || [], widget.containerId)) {
      let items = children.get(group.id)
      if (!items) {
        items = []
        children.set(group.id, items)
        level.push({ group, children: items })
      }
      level = items
    }
    level.push({ widget })
  }
  return roots
}

/** Keep intermediate empty groups addressable until the caller finishes a batch. */
export function moveToContainer(column: BuilderColumn, id: string, target?: string): BuilderColumn {
  const block = column.widgets.find(w => w.id === id)
  const groups = column.containers || []
  if (!block || block.containerId === target || !canNest(block.type) || (target && !groups.some(g => g.id === target))) return column
  const rest = column.widgets.filter(w => w !== block)
  const siblings = rest.filter(w => target && containerChain(groups, w.containerId).some(g => g.id === target))
  const at = siblings.length ? rest.indexOf(siblings[siblings.length - 1]) + 1 : column.widgets.indexOf(block)
  rest.splice(at, 0, { ...block, containerId: target })
  return { ...column, widgets: rest }
}

export function compactContainers(column: BuilderColumn): BuilderColumn {
  if (!column.containers?.length && !column.widgets.some(w => w.containerId)) return column
  const widgets: BuilderWidget[] = []
  const used = new Set<string>()
  function visit(items: LayoutItem[]) {
    for (const item of items) {
      if ('widget' in item) widgets.push(item.widget)
      else { used.add(item.group.id); visit(item.children) }
    }
  }
  visit(layoutItems(column))
  const { containers, ...base } = column
  return { ...base, widgets, ...(used.size ? { containers: containers?.filter(g => used.has(g.id)) } : {}) }
}
