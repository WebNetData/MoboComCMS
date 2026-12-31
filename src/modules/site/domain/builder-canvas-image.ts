import { BUILDER_ITEMS_LIMIT, BUILDER_ITEM_TEXT_LIMIT, safeSrc, widgetTextLimit, type BuilderWidget } from './builder'
import { layerImage } from './builder-backgrounds'
import { photoOptions } from './builder-artwork'
import { readCanvasRows } from './builder-canvas-items'

export type CanvasPhoto = {
  src: string; alt: string; altLimit: number
  row?: { index: number; type: 'gallery' | 'carousel'; focus: string }
}

export function canvasImages(widget: BuilderWidget | null): CanvasPhoto[] {
  if (!widget || widget.props.srcSource) return []
  const type = widget.type
  if (type === 'gallery' || type === 'carousel') {
    const rows = readCanvasRows(widget)
    if (!rows) return []
    return rows.flatMap((item, index) => {
      const src = safeSrc(item.src)
      return src ? [{ src, alt: item.alt ?? '', altLimit: BUILDER_ITEM_TEXT_LIMIT,
        row: { index, type, focus: photoOptions(item).photoFocus ?? '' } }] : []
    })
  }
  if (type !== 'image' && type !== 'hero') return []
  const { src = '', alt = '', altSource } = widget.props
  return [{ src, alt, altLimit: altSource ? 0 : widgetTextLimit(widget.type, 'alt') ?? 0 }]
}

export function canvasImage(widget: BuilderWidget | null, index?: number) {
  return canvasImages(widget).find(item => item.row?.index === index)
}

export function canvasImageUrl(url: unknown) {
  return typeof url === 'string' && url.startsWith('/') ? layerImage(url, safeSrc) : ''
}

/** Apply only to the original immutable widget. No resolved sample or asset metadata is stored. */
export function replaceCanvasImage(current: BuilderWidget | null, original: BuilderWidget, url: string,
  alt?: string, index?: number, focus?: string) {
  if (!current || current !== original || !canvasImageUrl(url)) return
  const source = canvasImage(current, index)
  if (!source || (alt !== undefined && (!source.altLimit || alt.length > source.altLimit))) return
  const text = alt === undefined ? source.alt : alt.trim()
  if (url === source.src && text === source.alt && (focus === undefined || focus === source.row?.focus)) return
  if (source.row) {
    if (url.length > BUILDER_ITEM_TEXT_LIMIT) return
    const rows = readCanvasRows(current)
    if (!rows) return
    const row = rows[source.row.index]
    row.src = url
    if (alt !== undefined) row.alt = text
    if (focus === '') delete row.photoFocus
    else if (focus !== undefined) {
      if (photoOptions({ photoFocus: focus }).photoFocus !== focus) return
      row.photoFocus = focus
    }
    const items = JSON.stringify(rows)
    if (items.length > BUILDER_ITEMS_LIMIT) return
    return { ...current.props, items }
  }
  if (focus !== undefined) return
  return { ...current.props, src: url, ...(alt !== undefined && { alt: text }) }
}
