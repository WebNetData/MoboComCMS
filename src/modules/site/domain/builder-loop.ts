import type { BuilderDoc } from './builder'
import { BASE_DYNAMIC_FIELDS } from './builder-surfaces'

const CARD_FIELDS = new Set<string>(BASE_DYNAMIC_FIELDS.filter(field => field !== 'url' && field !== 'author'))
const CARD_BLOCKS = new Set(['heading', 'divider', 'spacer'])
const fullyVisible = (item: { display?: unknown; adv?: { opacity?: number; hiddenT?: boolean }; style?: { hideOn?: string } }) =>
  !item.display && !item.adv?.hiddenT && item.adv?.opacity !== 0 && (item.style?.hideOn ?? 'none') === 'none'

/** Cards repeat inside a parent link. Admit only bounded, noninteractive content. */
export function isLoopTemplate(doc: BuilderDoc): boolean {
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
      if (!CARD_FIELDS.has(field)) return false
      if (field === 'title' && fullyVisible(section) && fullyVisible(column) && fullyVisible(block)) visibleTitle = true
    }
  }
  return visibleTitle
}
