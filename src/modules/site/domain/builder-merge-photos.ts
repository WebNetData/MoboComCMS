import type { BuilderWidget, JsonItem } from './builder'
import { hasImageSequence } from './builder-artwork'

export type PhotoDifference = { key: string; photo: { position: number; name: string } }

// Item rows have no stable IDs. Only the exact same non-empty source,
// present once in each version, can identify a photo independently of order.
function collection(widget: BuilderWidget) {
  if (!hasImageSequence(widget.type)) return
  let rows: unknown
  try { rows = JSON.parse(widget.props.items) } catch { return }
  if (!Array.isArray(rows) || rows.length > 48) return
  const unique = new Map<string, number | null>()
  for (const [index, item] of rows.entries()) {
    if (!item || typeof item !== 'object' || Array.isArray(item) ||
        Object.values(item).some(value => typeof value !== 'string')) return
    const src = item.src?.trim()
    if (src) unique.set(src, unique.has(src) ? null : index)
  }
  return { rows: rows as JsonItem[], unique }
}

export function changedPhotos(local: BuilderWidget, saved: BuilderWidget): PhotoDifference[] {
  const left = collection(local)
  const right = collection(saved)
  const result: PhotoDifference[] = []
  if (!left || !right) return result
  for (const [src, index] of left.unique) {
    const other = right.unique.get(src)
    if (index == null || other == null) continue
    const current = left.rows[index]
    const row = right.rows[other]
    if (current.src !== row.src || JSON.stringify(current) === JSON.stringify(row)) continue
    const name = (current.title || current.alt || current.titleEn || '').trim().slice(0, 70)
    result.push({ key: 'photo:' + src, photo: { position: index + 1, name } })
  }
  return result
}

export function applyPhoto(local: BuilderWidget, saved: BuilderWidget, key: string) {
  const src = key.slice('photo:'.length)
  const left = collection(local)
  const right = collection(saved)
  const index = left?.unique.get(src)
  const other = right?.unique.get(src)
  if (!left || !right || index == null || other == null || left.rows[index].src !== right.rows[other].src) return false
  left.rows[index] = right.rows[other]
  local.props.items = JSON.stringify(left.rows)
  return true
}
