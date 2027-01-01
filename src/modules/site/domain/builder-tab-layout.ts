import { blankColumns } from './builder-tab-canvas'
import type { BuilderColumn, BuilderDoc, BuilderWidget, JsonItem } from './builder'

// Store a sequence of direct widget IDs. Rank only the occupied sibling slots
// that still exist after visibility rules. A change never moves a group.
export const TAB_ORDER_LIMIT = 64
export const TAB_LINK_LIMIT = 8
type CheckLink = (value: string, limit: number) => boolean

export function tabOrder(row: JsonItem) {
  const result = new Set<string>()
  if ((!row.templateId && !blankColumns(row)) || !row.tabRank0) return []
  for (let i = 0; i < TAB_ORDER_LIMIT; i++) {
    const id = row['tabRank' + i]
    if (typeof id === 'string' && /^[\w-]{1,64}$/.test(id)) result.add(id)
  }
  return [...result]
}

export function withTabOrder(row: JsonItem, order: readonly string[]) {
  const next = { ...row }
  for (const key of Object.keys(next)) if (/^tabRank\d+$/.test(key)) delete next[key]
  order.slice(0, TAB_ORDER_LIMIT).forEach((id, i) => { next['tabRank' + i] = id })
  return next
}

function siblings(column: BuilderColumn) {
  const groups = new Map<string, BuilderWidget[]>()
  for (const widget of column.widgets) {
    if (widget.span?.start) continue
    const parent = widget.containerId || ''
    const list = groups.get(parent) ?? []
    list.push(widget)
    groups.set(parent, list)
  }
  return [...groups.values()].filter(list => list.length > 1)
}

export function orderedSiblings(list: BuilderWidget[], order: readonly string[]) {
  const widgets = new Map(list.map(widget => [widget.id, widget]))
  const ranked = order.flatMap(id => widgets.get(id) ?? [])
  if (ranked.length < 2) return list
  let index = 0
  return list.map(widget => order.includes(widget.id) ? ranked[index++] : widget)
}

export function tabGroups(doc: BuilderDoc) {
  return doc.sections.flatMap((section, s) => section.columns.flatMap((column, c) =>
    siblings(column).map(list => ({
      list, section: s + 1, column: c + 1,
      name: column.containers?.find(container => container.id === list[0].containerId)?.name || column.layerName,
    }))))
}

export function moveTabWidget(list: BuilderWidget[], order: string[], id: string, delta: 1 | -1) {
  const ordered = orderedSiblings(list, order).map(widget => widget.id)
  const index = ordered.indexOf(id)
  if (index < 0 || !ordered[index + delta]) return
  const rest = order.filter(key => !ordered.includes(key))
  ordered.splice(index, 1)
  ordered.splice(index + delta, 0, id)
  if (ordered.every((key, i) => key === list[i].id)) return rest
  return [...rest, ...ordered]
}

export function orderedColumn(column: BuilderColumn, order: string[]) {
  if (!order.length) return column.widgets
  const replacements = new Map<string, BuilderWidget>()
  for (const list of siblings(column)) {
    const ordered = orderedSiblings(list, order)
    list.forEach((widget, i) => replacements.set(widget.id, ordered[i]))
  }
  return column.widgets.map(widget => replacements.get(widget.id) ?? widget)
}

export function validTabLink(value: string, check: CheckLink) {
  if (!value || value !== value.trim() || !check(value, 600)) return false
  if (value.startsWith('/') || value.startsWith('#')) return true
  if (!/^https?:\/\//i.test(value)) return false
  try {
    const url = new URL(value)
    return !!url.hostname && !url.username && !url.password
  } catch { return false }
}

const linkTypes = ['button', 'hero', 'image', 'cta', 'countdown', 'icon-box', 'flip-box', 'alert']

export function tabLinks(row: JsonItem, check: CheckLink) {
  const values = new Map<string, string>()
  if (!row.templateId) return values
  for (let i = 0; i < TAB_LINK_LIMIT; i++) {
    const target = row['tabLink' + i], href = row['tabHref' + i]
    if (typeof target !== 'string' || typeof href !== 'string' || values.has(target)) continue
    const match = /^([a-z-]+):[\w-]{1,64}:(href|secondaryHref)$/.exec(target)
    if (!match || !linkTypes.includes(match[1]) || (match[1] === 'countdown' && href === '#')) continue
    if (match[2] === 'secondaryHref' && !['button', 'hero'].includes(match[1])) continue
    if (validTabLink(href, check)) values.set(target, href)
  }
  return values
}

export function withTabLinks(row: JsonItem, values: ReadonlyMap<string, string>) {
  const next = { ...row }
  for (const key of Object.keys(next)) if (/^tab(Link|Href)\d+$/.test(key)) delete next[key]
  let i = 0
  for (const [target, href] of values) {
    if (i === TAB_LINK_LIMIT) break
    next['tabLink' + i] = target
    next['tabHref' + i++] = href
  }
  return next
}

export function tabLinkFields({ id, type, props, layerName }: BuilderWidget) {
  if (!linkTypes.includes(type) || (type === 'countdown' && props.expiry !== 'button')) return []
  const keys = ['href']
  if ((type === 'button' || type === 'hero') && (props.secondaryLabel || props.secondaryLabelEn || props.secondaryLabelSource)) keys.push('secondaryHref')
  return keys.flatMap(key => {
    if (props[key + 'Source']) return []
    const label = key === 'href' ? 'label' : 'secondaryLabel'
    return [{ key, type, target: type + ':' + id + ':' + key, href: props[key] || '',
      name: props[label] || props[label + 'En'] || layerName || props.alt }]
  })
}
