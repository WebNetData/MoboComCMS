import { tabBlocks, type BuilderDoc, type WidgetType } from './builder'
import { linkedTemplates } from './builder-embeds'
import type { AdvancedStyle } from './builder-style'
import type { TransferKind } from './builder-transfer'
import type { NamedQuery } from './builder-queries'

export const MAX_DESIGN_BYTES = 600_000
export const DESIGN_FORMAT = 'mobocom.builder.design'
export type DesignComponent = { id: string; package: string; imageFields?: string[] }
export type DesignStyleMapping = { source: number; target: string; revision: string }
export type DesignCardMapping = DesignStyleMapping
export const MAX_DESIGN_IMAGE_MAPPINGS = 256
export type DesignImageMapping = { source: number; assetId: string; revision: number }
export type DesignImageSource = { url: string; count: number; mask: boolean }
export type DesignFragment = {
  kind: TransferKind
  fragment: BuilderDoc
  components?: DesignComponent[]
  imageSchema?: string
  imageSources?: DesignImageSource[]
  styleSources?: { firstLayer: string; name: string; count: number }[]
  styleTargets?: { id: string; name: string; revision: string }[]
  querySources?: { firstLayer: string; type: NamedQuery['type']; name: string; count: number }[]
  queryTargets?: { type: NamedQuery['type']; id: string; name: string; revision: string }[]
  cardSources?: { firstLayer: string; firstField: 'cardId' | 'alternateCardId'; type: 'posts' | 'products' | 'media'; name: string; count: number; alternate: number }[]
  cardTargets?: { type: 'posts' | 'products' | 'media'; id: string; name: string; revision: string }[]
}

const PACKAGE_COMPONENT_ID = /^cc-p[a-z0-9]{7}$/
const PACKAGE_ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

export function designComponentWidgets(fragment: BuilderDoc) {
  return fragment.sections.flatMap(section => section.columns.flatMap(column => column.widgets
    .filter(widget => widget.type === 'component')))
}

function validComponents(components: DesignComponent[] | undefined, fragment: BuilderDoc) {
  const refs = new Set(designComponentWidgets(fragment).map(widget => widget.props.componentId))
  if (!refs.size) return components === undefined
  if (!Array.isArray(components) || components.length !== refs.size) return false
  return components.every(item => item && typeof item.id === 'string' && PACKAGE_COMPONENT_ID.test(item.id)
    && typeof item.package === 'string' && item.package.length >= 2 && item.package.length <= 50
    && PACKAGE_ID.test(item.package) && refs.delete(item.id))
}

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

// An untitled panel can become visible again as soon as the editor supplies
// a title. File export must check dormant references as well as rendered ones.
function localPanel(raw: string | undefined) {
  try {
    const rows: unknown = JSON.parse(raw || '[]')
    return !Array.isArray(rows) || rows.some(row => row?.templateId || tabBlocks(row).some(({ widget }) => {
      return !portable.has(widget.type) || [widget.props.html, widget.props.htmlEn].some(value =>
        /<(?:iframe|object|embed|script|style)\b/i.test(value || ''))
    }))
  } catch { return true }
}

export function portableDesign({ fragment, kind, components }: DesignFragment, querySlots?: ReadonlySet<string>, cardSlots?: ReadonlySet<string>) {
  const { sections } = fragment
  if (fragment.mode !== 'builder' || !sections.length || (kind !== 'design' && sections.length !== 1)) return false
  if (!validComponents(components, fragment)) return false
  for (const section of sections) {
    if (local(section.adv)) return false
    for (const column of section.columns) {
      if (local(column.adv)) return false
      for (const widget of column.widgets) {
        const querySlot = (widget.type === 'posts' || widget.type === 'products') && querySlots?.has(widget.id)
        // A card never grants permission to import the feed's own record selectors.
        const cardSlot = widget.type === 'media' && cardSlots?.has(widget.id) && !widget.props.entries &&
          !widget.props.entrySource && widget.props.relation !== '@missing'
        if ((!portable.has(widget.type) && widget.type !== 'component' && !querySlot && !cardSlot) || local(widget.adv) || linkedTemplates(widget).length) return false
        if (widget.type === 'tabs' && localPanel(widget.props.items)) return false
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
