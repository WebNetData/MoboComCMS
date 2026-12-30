import type { BuilderDoc, WidgetType } from './builder'
import { linkedTemplates } from './builder-embeds'
import type { AdvancedStyle } from './builder-style'
import type { TransferKind } from './builder-transfer'

export const MAX_DESIGN_BYTES = 600_000
export const DESIGN_FORMAT = 'mobocom.builder.design'
export type DesignFragment = { kind: TransferKind; fragment: BuilderDoc }

// New widgets require a portability decision. Do not silently broaden a local feed,
// switch a form to a different owner or resolve a component against another site.
const portable = new Set<WidgetType>([
  'dynamic-value', 'heading', 'text', 'image', 'button', 'divider', 'spacer', 'video',
  'stats', 'list', 'faq', 'hero', 'cta', 'icon-box', 'tabs', 'testimonials', 'counters',
  'gallery', 'carousel', 'pricing', 'countdown', 'social', 'progress', 'slides',
  'accordion', 'flip-box', 'animated-headline', 'before-after', 'timeline', 'team',
  'logos', 'marquee', 'steps', 'comparison', 'video-box', 'alert', 'rating',
  'hotspots', 'filter-gallery', 'toc', 'share-tools', 'reading-progress', 'back-top',
])

function local(style?: AdvancedStyle) {
  return !!(style?.linkedStyle || style?.kitBreakpoints || style?.customCss || style?.classes?.length)
}

/** Clearing an imported anchor would redirect its fragment links to another section. */
export function conflictingAnchor(doc: BuilderDoc, fragment: BuilderDoc) {
  const used = new Set(doc.sections.map(section => section.anchor))
  for (const { anchor } of fragment.sections) {
    if (!anchor) continue
    if (used.has(anchor)) return anchor
    used.add(anchor)
  }
}

export function portableDesign({ fragment, kind }: DesignFragment) {
  const { sections } = fragment
  if (fragment.mode !== 'builder' || !sections.length || (kind !== 'design' && sections.length !== 1)) return false
  for (const section of sections) {
    if (local(section.adv)) return false
    for (const column of section.columns) {
      if (local(column.adv)) return false
      for (const widget of column.widgets) {
        if (!portable.has(widget.type) || local(widget.adv) || linkedTemplates(widget).length) return false
        if (widget.type === 'text' && [widget.props.html, widget.props.htmlEn].some(
          html => /<(?:iframe|object|embed|script|style)\b/i.test(html || ''),
        )) return false
      }
    }
  }
  if (kind === 'section' || kind === 'design') return true
  if (sections[0].columns.length !== 1) return false
  if (kind === 'column') return true
  const { widgets, containers } = sections[0].columns[0]
  if (kind === 'widget') return widgets.length === 1 && !widgets[0].containerId && !containers?.length
  return kind === 'group' && containers?.filter(g => !g.parentId).length === 1 &&
    !!widgets.length && widgets.every(w => !!w.containerId)
}
