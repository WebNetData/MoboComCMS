import type { BuilderWidget, JsonItem } from './builder'
import { hasImageSequence } from './builder-artwork'

type ItemLabel = { position: number; name: string }
export type ItemDifference = { key: string; photo?: ItemLabel; row?: ItemLabel }

// Lists have no stored row IDs. Only offer independent rows with a unique,
// unchanged label in both versions. Tabs and comparison tables have coupled
// settings and must still be restored as a whole.
const labels: Partial<Record<BuilderWidget['type'], string>> = {
  faq: 'q', accordion: 'title', list: 'title', steps: 'title', timeline: 'title',
  stats: 'label', counters: 'label', progress: 'label', pricing: 'title',
  team: 'name', testimonials: 'name', social: 'network', logos: 'src',
}

export function isItemKey(key?: string) {
  return key?.startsWith('photo:') || key?.startsWith('row:')
}

function collection(widget: BuilderWidget) {
  const photo = hasImageSequence(widget.type)
  const field = photo ? 'src' : labels[widget.type]
  if (!field) return
  let rows: unknown
  try { rows = JSON.parse(widget.props.items) } catch { return }
  if (!Array.isArray(rows) || rows.length > 48) return
  const unique = new Map<string, number | null>()
  for (const [index, item] of rows.entries()) {
    if (!item || typeof item !== 'object' || Array.isArray(item) ||
        Object.values(item).some(value => typeof value !== 'string')) return
    const name = item[field]?.trim() || (!photo && item[field + 'En']?.trim())
    if (name) unique.set(name, unique.has(name) ? null : index)
  }
  return { rows: rows as JsonItem[], unique, field, photo }
}

function matches(local: BuilderWidget, saved: BuilderWidget) {
  const left = collection(local)
  const right = collection(saved)
  if (!left || !right || local.type !== saved.type) return
  const { field, photo, rows } = left
  const changes = new Map<string, { index: number; row: JsonItem; label: ItemLabel }>()
  for (const [name, index] of left.unique) {
    const other = right.unique.get(name)
    if (index == null || other == null) continue
    const current = rows[index]
    const row = right.rows[other]
    if (current[field] !== row[field] || (!photo && current[field + 'En'] !== row[field + 'En'])) continue
    if (JSON.stringify(current) === JSON.stringify(row)) continue
    const title = photo || field === 'src' ? current.title || current.alt || current.titleEn || '' : name
    const key = photo ? 'photo:' + name : 'row:' + JSON.stringify([field, current[field], current[field + 'En']])
    changes.set(key, { index, row, label: { position: index + 1, name: title.trim().slice(0, 70) } })
  }
  return { rows, changes, photo }
}

export function changedItems(local: BuilderWidget, saved: BuilderWidget): ItemDifference[] {
  const result = matches(local, saved)
  if (!result) return []
  return Array.from(result.changes, ([key, { label }]) => result.photo ? { key, photo: label } : { key, row: label })
}

export function applyItems(local: BuilderWidget, saved: BuilderWidget, keys: string[]) {
  const result = matches(local, saved)
  if (!result) return false
  for (const key of keys) {
    const change = result.changes.get(key)
    if (!change) return false
    result.rows[change.index] = change.row
  }
  local.props.items = JSON.stringify(result.rows)
  return true
}
