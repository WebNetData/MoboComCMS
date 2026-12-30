import { validateBuilderDoc, type BuilderDoc, type BuilderSection, type BuilderWidget } from './builder'
import { applyItems, changedItems, isItemKey, type ItemDifference } from './builder-merge-items'
export { isItemKey }
import { changedSettings, applySetting } from './builder-merge-settings'
import { menuKeys } from './builder-menu'

const layoutFields = ['header', 'footer', 'postStyle'] as const
export type DraftLayoutField = typeof layoutFields[number]

export function draftLayoutOptions(local: BuilderDoc, remote: BuilderDoc) {
  if (local.mode !== 'builder' || remote.mode !== 'builder') return []
  return layoutFields.filter(key => {
    const fallback = key === 'postStyle' ? '' : 'default'
    return (local.layout?.[key] ?? fallback) !== (remote.layout?.[key] ?? fallback)
  })
}

export type DraftChoice = { sectionId: string; widgetId?: string; key?: string; scope?: 'section' | 'column' | 'container'; columnId?: string; containerId?: string }
type Field = ItemDifference & { widgetId: string; widgetType: BuilderWidget['type']; position: number }
type Difference = {
  state: 'local' | 'remote' | 'changed' | 'moved'
  section: BuilderSection
  position: number
  fields: Field[]
  settings?: ReturnType<typeof changedSettings>
}

// A selected value includes both languages, its dynamic source and its decorations.
// Collections stay atomic unless a row can be matched independently of its position.
const content = ['text', 'title', 'eyebrow', 'level', 'src', 'alt', 'label', 'href',
  'secondaryLabel', 'secondaryHref', 'variant', 'items', 'html', 'moreMode', 'menuSource']
function groupKeys(type: BuilderWidget['type'], key: string) {
  if (type === 'nav' && key === 'menuSource') return menuKeys
  if (type === 'media' && key === 'moreMode') return ['moreMode', 'moreLabel', 'moreLabelEn', 'moreHref', 'morePosition', 'moreStyle']
  // Comparison-table rows only make sense alongside their original column names.
  if (type === 'comparison' && key === 'items') return ['items', 'names', 'highlight']
  if (type === 'dynamic-value') return key === 'field' ? ['field', 'specKey'] : [key]
  return ['', 'En', 'Source', 'Before', 'After', 'SpecKey'].map(suffix => key + suffix)
}
const widgetFields = ['layerName', 'style', 'adv', 'display'] as const
const different = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b)
const widgets = (section: BuilderSection) => section.columns.flatMap(column => column.widgets)

function changedFields(local: BuilderSection, remote: BuilderSection) {
  const saved = new Map(widgets(remote).map(block => [block.id, block]))
  const fields: Field[] = []
  widgets(local).forEach((widget, index) => {
    const other = saved.get(widget.id)
    if (!other || other.type !== widget.type) return
    const info = { widgetId: widget.id, widgetType: widget.type, position: index + 1 }
    for (const key of widgetFields) {
      if (different(widget[key], other[key])) fields.push({ ...info, key })
    }
    if (widget.type === 'html' || widget.type === 'component') return
    for (const key of widget.type === 'dynamic-value' ? ['field', 'as', 'label', 'fallback'] : content) {
      if (key === 'menuSource' && widget.type !== 'nav') continue
      if (key === 'moreMode' && widget.type !== 'media') continue
      if (key === 'html' && widget.type !== 'text') continue
      if (!groupKeys(widget.type, key).some(k => widget.props[k] !== other.props[k])) continue
      fields.push({ ...info, key })
      if (key === 'items') for (const item of changedItems(widget, other)) fields.push({ ...info, ...item })
    }
  })
  return fields
}

/** Two-way comparison. A difference alone cannot tell which author made an edit. */
export function draftMergeOptions(local: BuilderDoc, remote: BuilderDoc) {
  const localIds = new Set(local.sections.map(section => section.id))
  const remoteById = new Map(remote.sections.map(section => [section.id, section]))
  const shared = remote.sections.filter(section => localIds.has(section.id))
  const changes: Difference[] = []
  let commonIndex = 0
  local.sections.forEach((section, index) => {
    const saved = remoteById.get(section.id)
    const position = index + 1
    if (!saved) return changes.push({ state: 'local', section, position, fields: [] })
    const moved = shared[commonIndex++]?.id !== section.id
    if (different(section, saved)) changes.push({ state: 'changed', section, position, fields: changedFields(section, saved), settings: changedSettings(section, saved, position) })
    else if (moved) changes.push({ state: 'moved', section, position, fields: [] })
  })
  remote.sections.forEach((section, index) => {
    if (!localIds.has(section.id)) changes.push({ state: 'remote', section, position: index + 1, fields: [] })
  })
  return changes
}

function copyField(widget: BuilderWidget, saved: BuilderWidget, key: string) {
  const group = widgetFields.find(name => name === key)
  if (group) {
    if (group === 'style') widget.style = saved.style
    else if (group === 'layerName') {
      if (saved.layerName) widget.layerName = saved.layerName
      else delete widget.layerName
    } else if (group === 'adv') {
      if (saved.adv) widget.adv = saved.adv
      else delete widget.adv
    } else if (saved.display) widget.display = saved.display
    else delete widget.display
    return
  }
  for (const name of groupKeys(widget.type, key)) {
    if (Object.hasOwn(saved.props, name)) widget.props[name] = saved.props[name]
    else delete widget.props[name]
  }
}

/** Stage selected saved values in a copy of the author's draft. The editor owns
 * history, revision checks and the separate, permission-checked save action. */
export function mergeBuilderDraft(local: BuilderDoc, remote: BuilderDoc, choices: DraftChoice[],
  layout: readonly DraftLayoutField[] = []): BuilderDoc | null {
  if ((!choices.length && !layout.length) || local.mode !== 'builder' || remote.mode !== 'builder') return null
  const options = draftLayoutOptions(local, remote)
  if (new Set(layout).size !== layout.length || layout.some(key => !options.includes(key))) return null
  const allowed = new Map(draftMergeOptions(local, remote).map(row => [row.section.id, row]))
  const whole = new Set<string>()
  const fields: DraftChoice[] = []
  const settings: { sectionId: string; item: ReturnType<typeof changedSettings>[number] }[] = []
  const seen = new Set<string>()
  for (const choice of choices) {
    const { sectionId, widgetId, key } = choice
    const row = allowed.get(sectionId)
    if (!row || row.state === 'moved') return null
    const id = JSON.stringify([sectionId, choice.scope, choice.columnId, choice.containerId, widgetId, key])
    if (seen.has(id)) return null
    seen.add(id)
    if (choice.scope !== undefined) {
      const item = row.settings?.find(entry => entry.scope === choice.scope
        && entry.columnId === choice.columnId && entry.containerId === choice.containerId && entry.key === key)
      if (!item || widgetId !== undefined) return null
      settings.push({ sectionId, item })
    } else if (choice.columnId !== undefined || choice.containerId !== undefined) return null
    else if (widgetId === undefined && key === undefined) whole.add(sectionId)
    else if (row.fields.some(field => field.widgetId === widgetId && field.key === key)) fields.push(choice)
    else return null
  }

  const saved = new Map(remote.sections.map(section => [section.id, section]))
  const sections = local.sections.flatMap(section => {
    if (!whole.has(section.id)) return [section]
    const replacement = saved.get(section.id)
    return replacement ? [replacement] : []
  })
  // Insert additions before their next surviving saved neighbor without reordering local sections.
  remote.sections.forEach((section, index) => {
    if (!whole.has(section.id) || allowed.get(section.id)?.state !== 'remote') return
    const next = remote.sections.slice(index + 1).find(item => sections.some(s => s.id === item.id))
    const at = next ? sections.findIndex(s => s.id === next.id) : sections.length
    sections.splice(at, 0, section)
  })
  const draft = structuredClone({ ...local, sections })
  for (const { sectionId, item } of settings) {
    const from = saved.get(sectionId)
    const to = draft.sections.find(section => section.id === sectionId)
    if (!from || !to || whole.has(sectionId) || !applySetting(to, from, item)) return null
  }
  const anchors = draft.sections.map(section => section.anchor).filter(Boolean)
  if (new Set(anchors).size !== anchors.length) return null
  if (layout.length) {
    const settings = draft.layout ?? { header: 'default', footer: 'default' }
    for (const key of layout) {
      if (key !== 'postStyle') settings[key] = remote.layout?.[key] ?? 'default'
      else if (remote.layout?.postStyle) settings.postStyle = remote.layout.postStyle
      else delete settings.postStyle
    }
    draft.layout = settings
  }
  const selectedItems = new Map<BuilderWidget, { source: BuilderWidget; keys: string[] }>()
  for (const { sectionId, widgetId, key } of fields) {
    if (whole.has(sectionId) || !key) return null
    const from = saved.get(sectionId)
    const to = draft.sections.find(s => s.id === sectionId)
    const source = from && widgets(from).find(w => w.id === widgetId)
    const target = to && widgets(to).find(w => w.id === widgetId)
    if (!source || !target || source.type !== target.type) return null
    if (isItemKey(key)) {
      if (fields.some(field => field.sectionId === sectionId && field.widgetId === widgetId && field.key === 'items')) return null
      const group = selectedItems.get(target)
      if (group) group.keys.push(key)
      else selectedItems.set(target, { source, keys: [key] })
    } else copyField(target, structuredClone(source), key)
  }
  for (const [target, { source, keys }] of selectedItems) {
    if (!applyItems(target, source, keys)) return null
  }
  try {
    // Reject invalid element collisions and limits, without normalizing unrelated unsaved edits.
    const checked = validateBuilderDoc(draft)
    // Do not accept a malformed reference that validation would silently replace.
    if (layout.some(key => checked.layout?.[key] !== draft.layout?.[key])) return null
    for (const { sectionId, widgetId, key } of fields) {
      if (!key) return null
      const before = draft.sections.find(section => section.id === sectionId)
      const after = checked.sections.find(section => section.id === sectionId)
      const target = before && widgets(before).find(widget => widget.id === widgetId)
      const normalized = after && widgets(after).find(widget => widget.id === widgetId)
      if (!target || !normalized) return null
      if (isItemKey(key) && normalized.props.items !== target.props.items) return null
      const spec = target.type === 'dynamic-value' ? 'specKey' : key + 'SpecKey'
      if (target.props[spec] !== normalized.props[spec] ||
        (target.type === 'dynamic-value' && target.props[key] !== normalized.props[key])) return null
    }
    const checkedSettings = new Map<string, ReturnType<typeof changedSettings>>()
    for (const { sectionId, item } of settings) {
      let changes = checkedSettings.get(sectionId)
      if (!changes) {
        const before = draft.sections.find(section => section.id === sectionId)
        const after = checked.sections.find(section => section.id === sectionId)
        if (!before || !after) return null
        changes = changedSettings(before, after, item.position)
        checkedSettings.set(sectionId, changes)
      }
      if (item.scope === 'container' && !checked.sections.find(section => section.id === sectionId)?.columns
        .find(column => column.id === item.columnId)?.containers?.some(group => group.id === item.containerId)) return null
      if (changes.some(entry => entry.scope === item.scope && entry.key === item.key && entry.columnId === item.columnId && entry.containerId === item.containerId)) return null
    }
    return draft
  } catch {
    return null
  }
}
