import type { BuilderColumn, BuilderWidget } from '@/modules/site/domain/builder'
import {
  canNest, compactContainers, containerChain, DEFAULT_LAYOUT, MAX_CONTAINERS, MAX_DEPTH, moveToContainer, type LayoutContainer,
} from '@/modules/site/domain/builder-layout'

export function assignContainer(column: BuilderColumn, id: string, target?: string): BuilderColumn {
  const moved = moveToContainer(column, id, target)
  return moved === column ? column : compactContainers(moved)
}

export function wrapWidget(column: BuilderColumn, widget: BuilderWidget, name: string): BuilderColumn {
  const groups = column.containers || []
  if (groups.length >= MAX_CONTAINERS || !canNest(widget.type) || !column.widgets.includes(widget)
      || containerChain(groups, widget.containerId).length >= MAX_DEPTH) return column
  const id = 'g-' + Math.random().toString(36).slice(2, 12)
  if (groups.some(g => g.id === id)) return column
  const group: LayoutContainer = {
    id, name, parentId: widget.containerId, layout: { ...DEFAULT_LAYOUT },
    inset: 16, radius: 16, tone: 'outline', span: widget.span,
  }
  return compactContainers({
    ...column, containers: [...groups, group],
    widgets: column.widgets.map(w => w === widget ? { ...w, containerId: id, span: undefined } : w),
  })
}

/** Dissolve only the wrapper. Keep child wrappers and every widget in their reading order. */
export function unwrapContainer(column: BuilderColumn, id: string): BuilderColumn {
  const group = column.containers?.find(item => item.id === id)
  if (!group) return column
  return compactContainers({
    ...column,
    containers: column.containers?.filter(g => g.id !== id).map(g => g.parentId === id ? { ...g, parentId: group.parentId, span: g.span || group.span } : g),
    widgets: column.widgets.map(w => w.containerId === id ? { ...w, containerId: group.parentId, span: w.span || group.span } : w),
  })
}

export function editContainer(column: BuilderColumn, id: string, patch: Partial<Omit<LayoutContainer, 'id'>>) {
  const containers = column.containers?.map(group => group.id === id ? { ...group, ...patch } : group)
  if (!containers) return column
  try {
    for (const group of containers) containerChain(containers, group.id)
  } catch { return column }
  return compactContainers({ ...column, containers })
}
