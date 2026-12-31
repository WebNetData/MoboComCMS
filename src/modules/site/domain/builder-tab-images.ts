import type { BuilderDoc, BuilderWidget, JsonItem } from './builder'
import { layerImage } from './builder-backgrounds'

export const TAB_IMAGE_LIMIT = 8
export const TAB_ALT_LIMIT = 160
export type TabImage = { src?: string; alt: string }
type CheckSource = (value: string) => string

// Keep the shared item length limit. Never turn a truncated URL into another image.
export function tabImageSource(value: string, safeSrc: CheckSource) {
  return value.length <= 600 ? layerImage(value, safeSrc) : ''
}

export function tabImageValues(row: JsonItem, safeSrc: CheckSource) {
  const values = new Map<string, TabImage>()
  if (!row.templateId) return values
  for (let i = 0; i < TAB_IMAGE_LIMIT; i++) {
    const target = row['tabImage' + i], src = row['tabSrc' + i], alt = row['tabAlt' + i]
    if (typeof target !== 'string' || !/^(image|hero):[\w-]{1,64}$/.test(target) ||
      typeof alt !== 'string' || alt.length > TAB_ALT_LIMIT || values.has(target)) continue
    if (src === undefined) values.set(target, { alt })
    else if (typeof src === 'string' && tabImageSource(src, safeSrc)) values.set(target, { src, alt })
  }
  return values
}

export function withTabImages(row: JsonItem, values: ReadonlyMap<string, TabImage>) {
  const next = { ...row }
  for (const key of Object.keys(next)) if (/^tab(Image|Src|Alt)\d+$/.test(key)) delete next[key]
  let i = 0
  for (const [target, { src, alt }] of values) {
    if (i >= TAB_IMAGE_LIMIT) break
    next['tabImage' + i] = target
    if (src) next['tabSrc' + i] = src
    next['tabAlt' + i] = alt
    i++
  }
  return next
}

export function tabImageTarget({ type, id, props }: BuilderWidget) {
  if ((type === 'image' || type === 'hero') && !props.srcSource && !props.altSource) return type + ':' + id
}

export function tabImageFields(doc: BuilderDoc) {
  return doc.sections.flatMap(section => section.columns.flatMap(column => column.widgets.flatMap(widget => {
    const target = tabImageTarget(widget)
    return target ? [{ target, name: widget.layerName, type: widget.type,
      src: widget.props.src || '', alt: widget.props.alt || '' }] : []
  })))
}
