import type { BuilderKit } from './builder-kit'
import { readLinkedStyles, sharedValues, type LinkedStyle } from './builder-linked-styles'
import type { AdvancedStyle } from './builder-style'
import { GRID_BREAKPOINT_DEFAULTS, type ViewportLimits } from './grid-breakpoints'

/** Reverting changes only direct values. Re-resolve the current parent chain
 * using the same reader as the write, even when the old parent was different. */
export function restoredAppearance(styles: LinkedStyle[], previous: LinkedStyle) {
  const ownValues = previous.ownValues ?? previous.values
  const updated = styles.map(style => style.id === previous.id ? { ...style, ownValues } : style)
  return readLinkedStyles(updated).find(style => style.id === previous.id)
}

/** Optimistic review guard for the inputs that can change a restore sample.
 * Keep unrelated library edits and colour labels out of the comparison. */
export function styleReviewVersion(kit: BuilderKit, id: string) {
  const byId = new Map(kit.styles?.map(style => [style.id, style]))
  const chain = new Map<string, number>()
  let current = byId.get(id)
  while (current && !chain.has(current.id)) {
    chain.set(current.id, current.version)
    current = current.parentId ? byId.get(current.parentId) : undefined
  }
  return JSON.stringify([[...chain], kit.colors.map(color => [color.id, color.hex]),
    kit.bodyFont, kit.headingFont, kit.headingWeight, kit.scale, kit.styleBreakpoints ?? null])
}

/** Expand only the responsive fields in SHARED_GROUPS. Strip media overrides
 * before generating sample CSS so the outer browser width cannot override it. */
export function sharedStyleAtWidth(input: AdvancedStyle, width: number, limits: ViewportLimits = GRID_BREAKPOINT_DEFAULTS) {
  const { fontSizeM, fontSizeT, paddingM, paddingT, ...base } = sharedValues(input) ?? {}
  const mobile = width <= limits.mobile
  const tablet = !mobile && width <= limits.tablet
  const size = mobile ? fontSizeM : tablet ? fontSizeT : undefined
  const padding = mobile ? paddingM : tablet ? paddingT : undefined
  if (size !== undefined) base.fontSize = size
  if (padding) base.padding = padding
  return base
}
