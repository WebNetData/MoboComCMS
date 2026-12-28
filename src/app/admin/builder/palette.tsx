'use client'

import Icon from '@/components/site/Icon'
import { useState } from 'react'
import { WIDGET_LABELS, type BuilderDoc, type WidgetType, POST_SLOT_TYPES, PRODUCT_SLOT_TYPES } from '@/modules/site/domain/builder'
import type { Sel } from './state'
import type { DragState } from './canvas'
import LayerNavigator from './LayerNavigator'
import { BuilderDiscovery } from './builder-discovery'
import { discoveryTerms, matchesDiscovery } from './discovery-search'

type L = (en: string, fa: string) => string

const GROUPS: { titleEn: string; titleFa: string; types: WidgetType[] }[] = [
  { titleEn: 'Live context', titleFa: 'محتوا و پیشخوان پویا', types: ['dynamic-value', 'surface-content', 'dashboard-part'] },
  { titleEn: 'Content', titleFa: 'محتوا', types: ['heading', 'text', 'image', 'button', 'video', 'nav'] },
  { titleEn: 'Structure', titleFa: 'ساختار', types: ['divider', 'spacer', 'stats', 'list', 'faq'] },
  { titleEn: 'Showcase', titleFa: 'نمایشی', types: ['icon-box', 'tabs', 'testimonials', 'counters', 'progress', 'pricing', 'countdown'] },
  { titleEn: 'Advanced', titleFa: 'پیشرفته', types: ['accordion', 'flip-box', 'animated-headline', 'before-after', 'timeline', 'team', 'logos', 'marquee', 'steps', 'comparison', 'video-box', 'alert', 'rating', 'component'] },
  { titleEn: 'Interactive design', titleFa: 'طراحی تعاملی', types: ['hotspots', 'filter-gallery', 'content-switch', 'panel', 'toc', 'share-tools', 'reading-progress', 'back-top'] },
  { titleEn: 'Media & social', titleFa: 'رسانه و شبکه‌ها', types: ['slides', 'gallery', 'carousel', 'social'] },
  { titleEn: 'Sections', titleFa: 'بخش‌های آماده', types: ['hero', 'cta', 'plans', 'posts', 'products', 'media', 'hosting', 'vip-cta', 'network', 'form'] },
  { titleEn: 'Code & templates', titleFa: 'کد و قالب', types: ['html', 'template'] },
]

const POST_GROUP = { titleEn: 'Article parts', titleFa: 'اجزای مقاله', types: [...POST_SLOT_TYPES] as WidgetType[] }
const PRODUCT_GROUP = { titleEn: 'Product parts', titleFa: 'اجزای محصول', types: [...PRODUCT_SLOT_TYPES] as WidgetType[] }
const CHROME_GROUP = { titleEn: 'Site header & footer', titleFa: 'هدر و فوتر سایت', types: ['site-header', 'site-footer', 'nav'] as WidgetType[] }

/** Extra block groups offered for the page being edited. */
function groupsFor(pageId = '') {
  if (pageId.startsWith('post-') || pageId.startsWith('tpl-post-')) return [POST_GROUP, ...GROUPS]
  if (pageId.startsWith('product-') || pageId.startsWith('tpl-product-')) return [PRODUCT_GROUP, ...GROUPS]
  if (pageId.startsWith('tpl-header-') || pageId.startsWith('tpl-footer-')) return [CHROME_GROUP, ...GROUPS]
  return GROUPS
}

type Props = {
  doc: BuilderDoc
  sel: Sel | null
  L: L
  drag: DragState
  setDrag: (drag: DragState) => void
  pageId?: string
  onLayerMove: (next: BuilderDoc, selection: Sel, history: true) => void
  transfer: React.ReactNode
  onSelect: (sel: Sel) => void
  onAddSection: (columns: number) => void
  onAddWidget: (type: WidgetType) => void
  onDropWidget: (to: { sectionId: string; columnId: string; index?: number }) => void
  onDropSection: (toSectionId: string) => void
}

export default function Palette({ doc, sel, L, drag, setDrag, pageId, onLayerMove, transfer, onSelect, onAddSection, onAddWidget, onDropWidget, onDropSection }: Props) {
  const [query, setQuery] = useState('')
  const terms = discoveryTerms(query)
  const groups = groupsFor(pageId).map(group => ({
    ...group,
    types: group.types.filter(type => matchesDiscovery(terms, type, WIDGET_LABELS[type].en, WIDGET_LABELS[type].fa, group.titleEn, group.titleFa)),
  })).filter(group => group.types.length)
  const count = groups.reduce((total, group) => total + group.types.length, 0)
  return <aside className="builder-panel">
    <h2>{L('Add a block', 'افزودن بلوک')}</h2>
    <div className="bld-sect-add">
      {[1, 2, 3, 4].map((count) => <button
        key={count}
        type="button"
        className="btn btn-ghost btn-sm"
        draggable
        onDragStart={(event) => { try { event.dataTransfer.setData('text/plain', `section:${count}`); event.dataTransfer.effectAllowed = 'copy' } catch { /* ignore */ } setDrag({ kind: 'palette-section', columns: count }) }}
        onDragEnd={() => setDrag(null)}
        onClick={() => onAddSection(count)}
      >
        {count === 1 ? L('Section', 'بخش') : L(`${count}-col section`, `بخش ${count} ستونه`)}
      </button>)}
    </div>
    {transfer}
    <BuilderDiscovery label={L('Search blocks', 'جست‌وجوی بلوک‌ها')} query={query} onQuery={setQuery} count={count} L={L} />
    {groups.map((group) => <div className="bld-group" key={group.titleEn}>
      <h3>{L(group.titleEn, group.titleFa)}</h3>
      <div className="builder-palette">
        {group.types.map((type) => <button data-vip={type === 'vip-cta' ? '' : undefined}
          key={type}
          type="button"
          draggable
          onDragStart={(event) => { try { event.dataTransfer.setData('text/plain', `block:${type}`); event.dataTransfer.effectAllowed = 'copy' } catch { /* ignore */ } setDrag({ kind: 'palette', type })}}
          onDragEnd={() => setDrag(null)}
          onClick={() => onAddWidget(type)}
        >
          <Icon name={type.includes('image') || type === 'gallery' ? 'image' : type === 'button' ? 'arrow' : type.includes('product') ? 'bag' : type === 'dynamic-value' ? 'bolt' : type === 'dashboard-part' ? 'user' : 'layers'} size={18} />
          {L(WIDGET_LABELS[type].en, WIDGET_LABELS[type].fa)}
        </button>)}
      </div>
    </div>)}

    <LayerNavigator {...{ doc, sel, L, drag, setDrag, onSelect, onLayerMove, onDropWidget, onDropSection }} />
  </aside>
}
