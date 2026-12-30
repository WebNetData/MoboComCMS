import type { BuilderDoc, BuilderWidget } from './builder'
import { BASE_DYNAMIC_FIELDS, MEDIA_DYNAMIC_FIELDS } from './builder-surfaces'

export function usesMediaCards(widget: BuilderWidget) {
  return widget.type === 'media' && ['grid', 'slides', 'masonry'].includes(widget.props.presentation)
}

/** Native media keeps dormant preferences for the next layout change. */
export function loopCardIds(widget: BuilderWidget) {
  if (widget.type !== 'posts' && widget.type !== 'products' && !usesMediaCards(widget)) return []
  return [widget.props.cardId, widget.props.alternateCardId].filter(Boolean)
}

const CARD_FIELDS = new Set<string>(BASE_DYNAMIC_FIELDS.filter(field => field !== 'url' && field !== 'author'))
const MEDIA_CARD_FIELDS = new Set<string>([...CARD_FIELDS, ...MEDIA_DYNAMIC_FIELDS])
const CARD_BLOCKS = new Set(['heading', 'divider', 'spacer'])
const fullyVisible = (item: { display?: unknown; adv?: BuilderWidget['adv']; style?: { hideOn?: string } }) =>
  !item.display && !item.adv?.hiddenT && !item.adv?.widthVisibility && item.adv?.opacity !== 0 && (item.style?.hideOn ?? 'none') === 'none'

/** Cards repeat inside a parent link. Admit only bounded, noninteractive content. */
export function isLoopTemplate(doc: BuilderDoc, mediaCard = false): boolean {
  const fields = mediaCard ? MEDIA_CARD_FIELDS : CARD_FIELDS
  if (doc?.mode !== 'builder' || doc.sections.length !== 1 || doc.code?.advanced || doc.code?.js?.trim() || doc.code?.css?.trim()) return false
  const [section] = doc.sections
  if (section.columns.length < 1 || section.columns.length > 3 || section.adv?.customCss || section.display?.entry) return false
  let count = 0
  let visibleTitle = false
  for (const column of section.columns) {
    if (column.adv?.customCss || column.display?.entry) return false
    for (const block of column.widgets) {
      count++
      if (count > 10 || block.adv?.customCss || block.display?.entry) return false
      if (block.type !== 'dynamic-value' && !(block.type === 'heading' && block.props.textSource)) {
        if (!CARD_BLOCKS.has(block.type)) return false
        continue
      }
      const field = block.type === 'heading' ? block.props.textSource : block.props.field || 'title'
      if (!fields.has(field)) return false
      if (field === 'title' && fullyVisible(section) && fullyVisible(column) && fullyVisible(block)) visibleTitle = true
    }
  }
  return visibleTitle
}
