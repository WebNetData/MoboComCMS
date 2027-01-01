import { blankColumns } from './builder-tab-canvas'
import type { BuilderDoc, JsonItem } from './builder'
import { COLUMN_DIRS, DEFAULT_LAYOUT, readLayout, type ColumnLayout } from './builder-layout'

export const TAB_FLOW_LIMIT = 8

// Column ids are document-wide. Group ids are local to their column.
export function tabFlows(row: JsonItem) {
  const result = new Map<string, ColumnLayout>()
  if (!row.templateId && !blankColumns(row)) return result
  for (let i = 0; i < TAB_FLOW_LIMIT; i++) {
    const target = row['tabFlow' + i], raw = row['tabLayout' + i]
    if (!target || !/^[\w-]{1,64}(?::[\w-]{1,64})?$/.test(target) || result.has(target) || !raw) continue
    try {
      const value = JSON.parse(raw)
      if (COLUMN_DIRS.includes(value?.dir)) result.set(target, readLayout(value))
    } catch { /* Invalid overrides inherit the template. */ }
  }
  return result
}

export function withTabFlows(row: JsonItem, values: ReadonlyMap<string, ColumnLayout>) {
  const next = { ...row }
  for (const key of Object.keys(next)) if (/^tab(Flow|Layout)\d+$/.test(key)) delete next[key]
  Array.from(values).slice(0, TAB_FLOW_LIMIT).forEach(([target, layout], i) => {
    next['tabFlow' + i] = target
    next['tabLayout' + i] = JSON.stringify(readLayout(layout))
  })
  return next
}

export function tabFlowTargets(doc: BuilderDoc) {
  return doc.sections.flatMap((section, s) => section.columns.flatMap((column, c) => {
    const location = { section: s + 1, column: c + 1 }
    return [
      { ...location, target: column.id, name: column.layerName, layout: column.layout ?? DEFAULT_LAYOUT },
      ...(column.containers ?? []).map((group, i) => ({
        ...location, target: column.id + ':' + group.id, name: group.name, group: i + 1, layout: group.layout,
      })),
    ]
  }))
}

export function projectTabFlows(doc: BuilderDoc, values: ReadonlyMap<string, ColumnLayout>): BuilderDoc {
  if (!values.size) return doc
  return { ...doc, sections: doc.sections.map(section => ({
    ...section, columns: section.columns.map(column => {
      const layout = values.get(column.id)
      const containers = column.containers?.map(group => {
        const flow = values.get(column.id + ':' + group.id)
        return flow ? { ...group, layout: flow } : group
      })
      return { ...column, ...(layout && { layout }), ...(containers && { containers }) }
    }),
  })) }
}
