import type { BuilderColumn, BuilderDoc, BuilderWidget, JsonItem } from './builder'
import { canNest, compactContainers, moveToContainer } from './builder-layout'

export const TAB_PARENT_LIMIT = 32

// An empty destination means the root of the original column.
export function tabParents(row: JsonItem) {
  const result = new Map<string, string>()
  if (!row.templateId) return result
  for (let i = 0; i < TAB_PARENT_LIMIT; i++) {
    const raw = row['tabParent' + i]
    if (typeof raw !== 'string') continue
    const match = /^([\w-]{1,64}:[\w-]{1,64}:[\w-]{1,64}):([\w-]{0,64})$/.exec(raw)
    if (match && !result.has(match[1]) && canNest(match[1].split(':')[1])) result.set(match[1], match[2])
  }
  return result
}

export function withTabParents(row: JsonItem, values: ReadonlyMap<string, string>) {
  const next = { ...row }
  for (const key of Object.keys(next)) if (/^tabParent\d+$/.test(key)) delete next[key]
  let index = 0
  for (const [key, destination] of values) {
    if (index === TAB_PARENT_LIMIT) break
    next['tabParent' + index++] = key + ':' + destination
  }
  return next
}

function parentKey(column: BuilderColumn, widget: BuilderWidget) {
  if (!column.containers?.length || widget.span?.start || !canNest(widget.type)) return
  return column.id + ':' + widget.type + ':' + widget.id
}

export function tabParentTargets(doc: BuilderDoc) {
  return doc.sections.flatMap((section, s) => section.columns.flatMap((column, c) =>
    column.widgets.flatMap((widget, w) => {
      const key = parentKey(column, widget)
      return key ? [{ key, widget, groups: column.containers ?? [], section: s + 1, column: c + 1, index: w + 1 }] : []
    })))
}

export function projectTabParents(doc: BuilderDoc, values: ReadonlyMap<string, string>): BuilderDoc {
  if (!values.size) return doc
  return { ...doc, sections: doc.sections.map(section => ({
    ...section, columns: section.columns.map(column => {
      let moved = column
      for (const widget of column.widgets) {
        const key = parentKey(column, widget)
        const target = key && values.get(key)
        if (target !== undefined) moved = moveToContainer(moved, widget.id, target || undefined)
      }
      return moved === column ? column : compactContainers(moved)
    }),
  })) }
}
