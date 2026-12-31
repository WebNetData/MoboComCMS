import { safeSrc, widgetTextLimit, type BuilderWidget } from './builder'
import { layerImage } from './builder-backgrounds'

export function canvasImage(widget: BuilderWidget | null) {
  if (!widget || (widget.type !== 'image' && widget.type !== 'hero') || widget.props.srcSource) return
  const { src = '', alt = '', altSource } = widget.props
  return { src, alt, altLimit: altSource ? 0 : widgetTextLimit(widget.type, 'alt') ?? 0 }
}

export function canvasImageUrl(url: unknown) {
  return typeof url === 'string' && url.startsWith('/') ? layerImage(url, safeSrc) : ''
}

/** Apply only to the original immutable widget. No resolved sample or asset metadata is stored. */
export function replaceCanvasImage(current: BuilderWidget | null, original: BuilderWidget, url: string, alt?: string) {
  if (!current || current !== original || !canvasImageUrl(url)) return
  const source = canvasImage(current)
  if (!source || (alt !== undefined && (!source.altLimit || alt.length > source.altLimit))) return
  const text = alt === undefined ? source.alt : alt.trim()
  if (url === source.src && text === source.alt) return
  return { ...current.props, src: url, ...(alt !== undefined && { alt: text }) }
}
