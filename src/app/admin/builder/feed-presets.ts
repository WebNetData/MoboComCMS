import { readFeedQuery, type BuilderDoc, type BuilderWidget } from '@/modules/site/domain/builder'

export type FeedPreset = {
  id: string
  type: 'posts' | 'products'
  title: string
  titleEn: string
  props: BuilderWidget['props']
}

/** A saved design may have the same IDs as the current page. Skip only the
 * selected object itself. Do not follow template references or load data. */
export function feedPresets(doc: BuilderDoc, widget: BuilderWidget): FeedPreset[] {
  const type = widget.type
  if (doc.mode !== 'builder' || (type !== 'posts' && type !== 'products')) return []
  const presets: FeedPreset[] = []
  for (const section of doc.sections) {
    for (const column of section.columns) {
      for (const source of column.widgets) {
        if (source.type !== type || source === widget) continue
        presets.push({
          id: source.id, type, title: source.props.title || '', titleEn: source.props.titleEn || '',
          props: readFeedQuery(type, source.props, true),
        })
      }
    }
  }
  return presets
}

export function sameFeedQuery(widget: BuilderWidget, preset: FeedPreset, includeNavigation = false) {
  if (widget.type !== preset.type) return false
  const current = readFeedQuery(preset.type, widget.props, includeNavigation)
  const next = readFeedQuery(preset.type, preset.props, includeNavigation)
  return Object.keys(next).every(key => current[key] === next[key])
}

export function applyFeedPreset(widget: BuilderWidget, preset: FeedPreset, includeNavigation = false) {
  if (widget.type !== preset.type || sameFeedQuery(widget, preset, includeNavigation)) return widget.props
  return { ...widget.props, ...readFeedQuery(preset.type, preset.props, includeNavigation) }
}
