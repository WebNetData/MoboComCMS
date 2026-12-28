import type { BuilderColumn, BuilderWidget } from './builder'

export const COLUMN_ALIGNS = ['start', 'center', 'end', 'stretch'] as const
export const COLUMN_DIRS = ['column', 'row', 'grid'] as const
export const COLUMN_JUSTIFY = ['start', 'center', 'end', 'between'] as const
export const COLUMN_GAPS = ['md', 'none', 'sm', 'lg', 'xl'] as const
export type Tracks = { desktop: number; tablet: number; mobile: number }
export type GridSpan = Tracks & { rows: number }
export type ColumnLayout = {
  dir: typeof COLUMN_DIRS[number]
  gap: typeof COLUMN_GAPS[number]
  justify: typeof COLUMN_JUSTIFY[number]
  align: typeof COLUMN_ALIGNS[number]
  wrap: boolean
  tracks?: Tracks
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

const row = (value: unknown) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {}) as Record<string, unknown>
const choice = <T extends string>(raw: unknown, allowed: readonly T[], fallback: T) => allowed.includes(raw as T) ? raw as T : fallback
const size = (n: unknown, max: number, fallback: number, min = 1) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback
const tracks = (value: unknown, defaults: Tracks) => {
  const x = row(value)
  return { desktop: size(x.desktop, 12, defaults.desktop), tablet: size(x.tablet, 8, defaults.tablet), mobile: size(x.mobile, 4, defaults.mobile) }
}

export function readSpan(value: unknown): { span?: GridSpan } {
  if (!value || typeof value !== 'object') return {}
  return { span: { ...tracks(value, DEFAULT_SPAN), rows: size(row(value).rows, 6, 1) } }
}

export function readLayout(value: unknown): ColumnLayout {
  const x = row(value)
  const dir = choice(x.dir, COLUMN_DIRS, 'column')
  return {
    dir, gap: choice(x.gap, COLUMN_GAPS, 'md'), justify: choice(x.justify, COLUMN_JUSTIFY, 'start'),
    align: choice(x.align, COLUMN_ALIGNS, 'stretch'), wrap: x.wrap === true,
    ...(dir === 'grid' ? { tracks: tracks(x.tracks, DEFAULT_TRACKS) } : {}),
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

export function canNest(type: string) {
  return type !== 'dashboard-part' && type !== 'surface-content' && type !== 'content' && !type.startsWith('post-') && !type.startsWith('product-')
}

export type LayoutItem = { widget: BuilderWidget } | { group: LayoutContainer; children: LayoutItem[] }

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
