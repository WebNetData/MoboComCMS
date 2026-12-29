import type { BuilderColumn, BuilderSection, BuilderSectionStyle } from './builder'

const styles = {
  background: ['bg', 'bgImage', 'tone'],
  spacing: ['gap', 'paddingY', 'valign'],
  width: ['width', 'widthPct'],
  mobile: ['stackM', 'reverseM'],
  hideOn: ['hideOn'],
} as const satisfies Record<string, readonly (keyof BuilderSectionStyle)[]>
const sectionKeys = ['anchor', 'adv', 'display'] as const
const columnKeys = ['width', 'layout', 'adv', 'display'] as const
type Setting = { position: number } & (
  | { scope: 'section'; columnId?: never; key: keyof typeof styles | typeof sectionKeys[number] }
  | { scope: 'column'; columnId: string; key: typeof columnKeys[number] }
)

const different = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b)

/** Match columns by ID, even if the author reordered or inserted siblings. */
export function changedSettings(local: BuilderSection, remote: BuilderSection, position: number) {
  const changes: Setting[] = []
  for (const key of Object.keys(styles) as Array<keyof typeof styles>) {
    if (styles[key].some(name => different(local.style[name], remote.style[name]))) {
      changes.push({ scope: 'section', position, key })
    }
  }
  for (const key of sectionKeys) {
    if (different(local[key], remote[key])) changes.push({ scope: 'section', position, key })
  }
  const saved = new Map(remote.columns.map(column => [column.id, column]))
  local.columns.forEach((column, index) => {
    const other = saved.get(column.id)
    if (!other) return
    for (const key of columnKeys) {
      if (different(column[key], other[key])) {
        changes.push({ scope: 'column', columnId: column.id, position: index + 1, key })
      }
    }
  })
  return changes
}

function copy<T extends BuilderColumn | BuilderSection | BuilderSectionStyle, K extends keyof T>(target: T, source: T, key: K) {
  if (Object.hasOwn(source, key)) target[key] = structuredClone(source[key])
  else delete target[key]
}

/** Only called with an option produced by changedSettings, never a raw request key. */
export function applySetting(target: BuilderSection, source: BuilderSection, setting: Setting) {
  if (setting.scope === 'column') {
    const from = source.columns.find(column => column.id === setting.columnId)
    const to = target.columns.find(column => column.id === setting.columnId)
    if (!from || !to) return false
    copy(to, from, setting.key)
  } else if (setting.key === 'anchor' || setting.key === 'adv' || setting.key === 'display') {
    copy(target, source, setting.key)
  } else {
    for (const key of styles[setting.key]) copy(target.style, source.style, key)
  }
  return true
}
