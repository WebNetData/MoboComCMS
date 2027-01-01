import { blankColumns } from './builder-tab-canvas'
import type { BuilderColumn, BuilderDoc, BuilderSection, BuilderWidget, JsonItem } from './builder'
import { canNest, compactContainers, containerChain, hasOwner, MAX_COLUMN_WIDGETS, moveToContainer } from './builder-layout'

export const TAB_PARENT_LIMIT = 32

// Local groups use the original value. Other columns use columnId:groupId.
// Cross-section transfers bind both section IDs before the column and group.
// An empty group means the column root.
export function tabParents(row: JsonItem) {
  const result = new Map<string, string>()
  if (!row.templateId && !blankColumns(row)) return result
  for (let i = 0; i < TAB_PARENT_LIMIT; i++) {
    const raw = row['tabParent' + i]
    if (typeof raw !== 'string') continue
    const match = /^([\w-]{1,64}:[\w-]{1,64}:[\w-]{1,64}):((?:(?:[\w-]{1,64}:){1,3})?[\w-]{0,64})$/.exec(raw)
    if (!match || result.has(match[1]) || !canNest(match[1].split(':')[1])) continue
    const parts = match[2].split(':').length
    if (parts === 3 || (parts === 4 && !row.templateId)) continue
    result.set(match[1], match[2])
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
  if (widget.span?.start || !canNest(widget.type)) return
  return column.id + ':' + widget.type + ':' + widget.id
}

function compatible(source: BuilderColumn, target: BuilderColumn) {
  // Request conditions have already filtered the visible document. CSS
  // breakpoints still apply after rendering and must survive a move.
  return source === target || (!hasOwner(source) && !hasOwner(target)
    && !!source.adv?.hiddenT === !!target.adv?.hiddenT
    && JSON.stringify(source.adv?.widthVisibility) === JSON.stringify(target.adv?.widthVisibility))
}

function matchingSections(from: BuilderSection, to: BuilderSection) {
  return !from.columns.some(hasOwner) && !to.columns.some(hasOwner)
    && from.style.hideOn === to.style.hideOn
    && !!from.adv?.hiddenT === !!to.adv?.hiddenT
    && JSON.stringify(from.adv?.widthVisibility) === JSON.stringify(to.adv?.widthVisibility)
    && JSON.stringify(from.display) === JSON.stringify(to.display)
}

function destinations(doc: BuilderDoc, from: BuilderSection, source: BuilderColumn, across: boolean) {
  return doc.sections.flatMap((section, s) => {
    const local = section === from
    if (!local && (!across || !matchingSections(from, section))) return []
    return section.columns.flatMap((column, index) => {
      if (!compatible(source, column)) return []
      if (!local && JSON.stringify(source.display) !== JSON.stringify(column.display)) return []
      const scope = local ? '' : from.id + ':' + section.id + ':'
      const prefix = source === column ? '' : scope + column.id + ':'
      const groups = column.containers ?? []
      const base = { section: s + 1, columnId: column.id, column: index + 1, name: column.layerName }
      return [
        { ...base, value: prefix, path: [] as { name: string; index: number }[] },
        ...groups.map(group => ({ ...base, value: prefix + group.id,
          path: containerChain(groups, group.id).map(g => ({ name: g.name, index: groups.indexOf(g) + 1 })),
        })),
      ]
    })
  })
}

export function tabParentTargets(doc: BuilderDoc, across = false) {
  return doc.sections.flatMap((section, s) => section.columns.flatMap((column, c) => {
    const options = destinations(doc, section, column, across)
    if (options.length < 2) return []
    return column.widgets.flatMap((widget, w) => {
      const key = parentKey(column, widget)
      return key ? [{ key, widget, options, section: s + 1, column: c + 1, index: w + 1 }] : []
    })
  }))
}

type Move = { source: BuilderColumn; target: BuilderColumn; widget: BuilderWidget; group?: string }

function plannedMoves(doc: BuilderDoc, columns: BuilderColumn[], values: ReadonlyMap<string, string>, across: boolean) {
  const moves: Move[] = []
  for (const section of doc.sections) for (const source of section.columns) {
    let options: ReturnType<typeof destinations> | undefined
    for (const widget of source.widgets) {
      const key = parentKey(source, widget)
      const value = key && values.get(key)
      if (value === undefined) continue
      options ??= destinations(doc, section, source, across)
      const option = options.find(entry => entry.value === value)
      if (!option) continue
      const target = doc.sections[option.section - 1].columns[option.column - 1]
      moves.push({ source, target, widget, group: value.split(':').at(-1) || undefined })
    }
  }
  // Count the whole batch so two full columns can exchange blocks. Undoing
  // a transfer may fill its source again. Every retry removes one move.
  const sizes = new Map(columns.map(column => [column, column.widgets.length]))
  function count({ source, target }: Move, delta: number) {
    sizes.set(source, sizes.get(source)! - delta)
    sizes.set(target, sizes.get(target)! + delta)
  }
  for (const move of moves) count(move, 1)
  for (;;) {
    const full = columns.find(column => sizes.get(column)! > MAX_COLUMN_WIDGETS)
    if (!full) break
    const last = moves.findLastIndex(move => move.target === full && move.source !== full)
    if (last === -1) break
    count(moves.splice(last, 1)[0], -1)
  }
  return moves
}

export function projectTabParents(doc: BuilderDoc, values: ReadonlyMap<string, string>, across = false): BuilderDoc {
  if (!values.size) return doc
  const columns = doc.sections.flatMap(section => section.columns)
  const moves = plannedMoves(doc, columns, values, across)
  if (!moves.length) return doc
  function project(column: BuilderColumn) {
    const outgoing = new Set(moves.filter(move => move.source === column && move.target !== column).map(move => move.widget))
    let moved = outgoing.size ? { ...column, widgets: column.widgets.filter(w => !outgoing.has(w)) } : column
    for (const { source, target, widget, group } of moves) {
      if (target !== column) continue
      if (source !== column) moved = { ...moved, widgets: [...moved.widgets, { ...widget, containerId: undefined }] }
      moved = moveToContainer(moved, widget.id, group)
    }
    return moved === column ? column : compactContainers(moved)
  }
  return { ...doc, sections: doc.sections.map(section => ({ ...section, columns: section.columns.map(project) })) }
}
