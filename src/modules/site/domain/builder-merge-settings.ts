import type { LayoutContainer } from './builder-layout'
import type { BuilderColumn, BuilderSection, BuilderSectionStyle } from './builder'

const styles = {
  background: ['bg', 'bgImage', 'tone'],
  layers: ['layers'],
  spacing: ['gap', 'paddingY', 'valign'],
  width: ['width', 'widthPct'],
  mobile: ['stackM', 'reverseM'],
  hideOn: ['hideOn'],
} as const satisfies Record<string, readonly (keyof BuilderSectionStyle)[]>
const sectionKeys = ['layerName', 'anchor', 'adv', 'display'] as const
const columnKeys = ['layerName', 'width', 'layout', 'adv', 'display'] as const
const containerKeys = ['name', 'layout', 'span', 'tone', 'inset', 'radius'] as const
type Setting = { position: number; containerId?: string } & (
  | { scope: 'section'; columnId?: never; key: keyof typeof styles | typeof sectionKeys[number] | 'topEdge' | 'bottomEdge' }
  | { scope: 'column'; columnId: string; key: typeof columnKeys[number] }
  | { scope: 'container'; columnId: string; containerId: string; columnPosition: number; name: string; key: typeof containerKeys[number] }
)

const different = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b)

// JSONB and validation may return object keys in another order. Array order
// still determines which layer paints in front and which stop comes first.
function layerSnapshot(value: unknown) {
  return JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
    : item)
}

/** Match columns by ID, even if the author reordered or inserted siblings. */
export function changedSettings(local: BuilderSection, remote: BuilderSection, position: number) {
  const changes: Setting[] = []
  for (const key of Object.keys(styles) as Array<keyof typeof styles>) {
    if (styles[key].some(name => name === 'layers'
      ? layerSnapshot(local.style.layers) !== layerSnapshot(remote.style.layers)
      : different(local.style[name], remote.style[name]))) {
      changes.push({ scope: 'section', position, key })
    }
  }
  for (const side of ['top', 'bottom'] as const) {
    if (different(local.style.edges?.[side], remote.style.edges?.[side])) {
      changes.push({ scope: 'section', position, key: side === 'top' ? 'topEdge' : 'bottomEdge' })
    }
  }
  for (const key of sectionKeys) {
    if (different(local[key], remote[key])) changes.push({ scope: 'section', position, key })
  }
  const saved = new Map(remote.columns.map(column => [column.id, column]))
  local.columns.forEach((column, index) => {
    const other = saved.get(column.id)
    if (!other) return
    const groups = new Map(other.containers?.map(group => [group.id, group]))
    column.containers?.forEach((group, groupIndex) => {
      const source = groups.get(group.id)
      if (!source || source.parentId !== group.parentId) return
      for (const key of containerKeys) {
        if (different(group[key], source[key])) {
          changes.push({ scope: 'container', columnId: column.id, columnPosition: index + 1,
            containerId: group.id, position: groupIndex + 1, name: group.name, key })
        }
      }
    })
    for (const key of columnKeys) {
      if (different(column[key], other[key])) {
        changes.push({ scope: 'column', columnId: column.id, position: index + 1, key })
      }
    }
  })
  return changes
}

function copy<T extends BuilderColumn | BuilderSection | BuilderSectionStyle | LayoutContainer, K extends keyof T>(target: T, source: T, key: K) {
  if (Object.hasOwn(source, key)) target[key] = structuredClone(source[key])
  else delete target[key]
}

/** Only called with an option produced by changedSettings, never a raw request key. */
export function applySetting(target: BuilderSection, source: BuilderSection, setting: Setting) {
  if (setting.scope !== 'section') {
    const from = source.columns.find(column => column.id === setting.columnId)
    const to = target.columns.find(column => column.id === setting.columnId)
    if (!from || !to) return false
    if (setting.scope === 'column') copy(to, from, setting.key)
    else {
      const saved = from.containers?.find(group => group.id === setting.containerId)
      const draft = to.containers?.find(group => group.id === setting.containerId)
      if (!saved || !draft || saved.parentId !== draft.parentId) return false
      copy(draft, saved, setting.key)
    }
  } else if (setting.key === 'topEdge' || setting.key === 'bottomEdge') {
    const side = setting.key === 'topEdge' ? 'top' : 'bottom'
    const edges = { ...target.style.edges }
    const saved = source.style.edges?.[side]
    if (saved) edges[side] = { ...saved }
    else delete edges[side]
    if (edges.top || edges.bottom) target.style.edges = edges
    else delete target.style.edges
  } else if (setting.key === 'layerName' || setting.key === 'anchor' || setting.key === 'adv' || setting.key === 'display') {
    copy(target, source, setting.key)
  } else {
    for (const key of styles[setting.key]) copy(target.style, source.style, key)
  }
  return true
}
