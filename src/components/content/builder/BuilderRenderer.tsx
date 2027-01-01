import { flowClass, trackStyle, renderLayoutItems } from './BuilderLayout'
import EdgeDecoration from './SectionEdge'
import SectionBackgrounds from './SectionBackgrounds'
import { deckOptions } from '@/modules/site/domain/builder-deck'
import { layoutItems } from '@/modules/site/domain/builder-layout'
import { artworkClass, artworkMask, cropStyle, hasImageSequence, photoOptions } from '@/modules/site/domain/builder-artwork'
import { maskStyle } from '@/modules/site/domain/builder-mask'
import { CardCover } from './LiveGrid'
import FeedGrid from './FeedGrid'
import MediaLoop from './MediaLoop'
import MediaListLayout from './MediaListLayout'
import SiteMenu from './SiteMenu'
import { resolveBranchPanels, type BranchPanels } from './menu-panels'
import SectionBarSlot from '@/components/site/SectionBarSlot'
import { menuNeedsPages, menuSection } from '@/modules/site/domain/builder-menu'
import { isLoopTemplate, loopCardIds, usesMediaCards } from '@/modules/site/domain/builder-loop'
import { visibleDesign } from '@/modules/site/domain/builder-visibility'
import { builderAudience, builderDisplayTime } from '@/modules/site/server/builder-audience'
import { renderInteractiveBlock } from './InteractiveBlock'
import { keyedItems } from '@/shared/keyed-items'
import { docHasSlotWidget } from '@/modules/site/domain/builder'
import { dashboardSurfaceDoc, dashboardPartChoices, ownerSurfaceDoc, DASHBOARD_PARTS, DYNAMIC_FIELDS, entryText, isLinkField, type BuilderValues, type DashboardPart } from '@/modules/site/domain/builder-surfaces'
import { resolveBindings } from '@/modules/site/domain/builder-bindings'
import BuilderHosting from './BuilderHosting'
import './specialist-homes.css'
import './form-appearance.css'
import Link from '@/components/AppLink'
import SiteImage from '@/components/media/SiteImage'
import { createHash } from 'node:crypto'
import type { ComponentType, CSSProperties, ReactNode } from 'react'
import { cleanWidgetHtml, sanitizeWidgetCss } from '@/shared/content/sanitize'
import { getBuilderLandingData, type BuilderLanding } from '@/modules/site/server/homepage'
import { withCanonicalContentLinks } from '@/modules/site/server/routes'
import { getPublicNavigationPages, type PublicNavigationPage } from '@/modules/site/server/navigation'
import type { LandingData, LandingPost, LandingProduct } from '@/modules/site/domain/homepage'
import { getBuilderPosts, getBuilderProducts, postQueryKey, productQueryKey, type PostQuery, type ProductQuery, postQueryOf, productQueryOf, type BuilderContext } from '@/modules/site/server/builder-data'
import { getServerTheme } from '@/i18n/server'
import SiteHeader from '@/components/SiteHeader'
import SiteFooter from '@/components/SiteFooter'
import LowDataEmbed from '@/components/media/LowDataEmbed'
import { getModuleStates } from '@/extensions/server/modules'
import { safeSrc, SOCIAL_NETWORKS, toEmbedUrl, type BuilderCode, type BuilderDoc, type BuilderSection, type BuilderWidget, type SlotWidgetType } from '@/modules/site/domain/builder'
import { BUNDLED_TEMPLATES } from '@/modules/site/domain/builder-templates'
import { listUserTemplates } from '@/modules/site/server/builder'
import { PlanCards, PublicForm } from '@/components/site/OptionalSections'
import { fieldPresentation, formPlacement } from '@/modules/site/domain/builder-form'
import NetworkGlobe from '@/components/site/NetworkGlobe'
import AdvancedCode from '@/components/content/builder/AdvancedCode'
import { getBuilderMedia, type BuilderMediaFeed } from '@/modules/media/server/queries'
import { mediaQueryOf } from '@/modules/site/domain/builder-entries'
import { AlbumCard, GameCard, PosterCard, SoftwareCard } from '@/components/media/MediaCards'
import { TrackList } from '@/components/media/PlayButton'
import { toPlayerTracks } from '@/components/media/player-types'
import Slider from '@/components/site/Slider'
import { isBlankTabKey, retiredTemplates, tabResolver, tabRows, type TabResolver } from '@/modules/site/domain/builder-embeds'
import { projectTab } from '@/modules/site/domain/builder-tab-copy'
import { builderMediaModule as mediaModule, builderWidgetModule, hasTabContent, linkedTemplates, nextDisplayChange } from '@/modules/site/domain/builder-content'
import { sectionClocks } from '@/modules/site/domain/builder-scroll-source'
import { widthVisibilityRule } from '@/modules/site/domain/builder-style-ranges'
import { advancedCss, pointerClass, styleClass, type AdvancedStyle } from '@/modules/site/domain/builder-style'
import Icon from '@/components/site/Icon'
import { BuilderCountdown, BuilderCounter, BuilderTabs } from '@/components/content/builder/BuilderInteractive'
import BuilderSlides from '@/components/content/builder/BuilderSlides'
import { getBuilderKit } from '@/modules/site/server/builder-kit'
import { styleResolver } from '@/modules/site/domain/builder-linked-styles'
import { canvasTextKey } from '@/modules/site/domain/builder-canvas-text'
import { canvasItemKey } from '@/modules/site/domain/builder-canvas-items'
import { queryResolver } from '@/modules/site/domain/builder-queries'
import { kitCss } from '@/modules/site/domain/builder-kit'
import { AnimatedWords, BeforeAfter, VideoBox } from '@/components/content/builder/BuilderBlocks'
import ComponentScript from '@/components/content/builder/ComponentScript'
import PointerEffects from '@/components/content/builder/PointerEffects'
import { componentCss, componentScript, componentValues, renderComponentHtml, type ComponentDef } from '@/modules/site/domain/components'
import { componentRegistry } from '@/modules/site/server/components'
import { sanitizePackageComponent } from '@/modules/packages/server/components'
import { getSiteConfig } from '@/modules/site/config/store'

export type BuilderLocale = 'fa' | 'en'

/** Node slots a single-post / single-product template places the real entry parts into. */
export type BuilderSlots = Partial<Record<SlotWidgetType | `dashboard-${DashboardPart}`, ReactNode>>

export type { BuilderContext } from '@/modules/site/server/builder-data'

type Ctx = {
  locale: BuilderLocale
  landing: BuilderLanding | null
  templates: Map<string, BuilderDoc> | null
  loopCard: (id: string, media?: boolean) => BuilderDoc | undefined
  resolveTab: TabResolver
  localStyles?: ReadonlySet<AdvancedStyle | undefined>
  branchPanels: BranchPanels
  depth: number
  /** The site's custom components and brand, loaded only when the page places a component. */
  components?: Map<string, ComponentDef>
  brand?: string
  values?: BuilderValues
  slots?: BuilderSlots
  nav?: PublicNavigationPage[] | null
  /** Admin live preview: show placeholders for empty blocks so they stay selectable. */
  preview?: boolean
  /** Rendering a saved template inside another document: omit editor ids. */
  nested?: boolean
  gridPath?: string
  inCard?: boolean
  context: BuilderContext
  /** Feature module switches — blocks of disabled modules render nothing. */
  modules: Record<string, boolean>
  posts: Map<string, LandingPost[]>
  products: Map<string, LandingProduct[]>
  media: Map<string, BuilderMediaFeed>
  theme: string
}

const DYNAMIC = new Set(['plans', 'network', 'form'])
const SLOT_TYPES = new Set<string>(['post-header', 'post-cover', 'content', 'post-footer', 'product-hero', 'product-gallery', 'product-info', 'product-purchase', 'product-usp', 'product-tabs', 'surface-content'])
/** All widgets of a document, including those inside saved templates it embeds. */
function collectWidgets(doc: BuilderDoc, templates: Map<string, BuilderDoc> | null, resolveTab: TabResolver, branchPanels: BranchPanels, depth = 0): BuilderWidget[] {
  const own = doc.sections.flatMap((section) => section.columns.flatMap((column) => column.widgets))
  if (!templates || depth >= 3) return own
  const ids = new Set(own.flatMap(widget => {
    if (widget.type === 'nav') return branchPanels(widget).map(row => row.templateId).filter(id => resolveTab(id, depth, true))
    const links = linkedTemplates(widget)
    return widget.type === 'tabs' ? links.filter(id => resolveTab(id, depth)) : links
  }))
  return own.concat([...ids].flatMap(id => {
    const child = templates.get(id)
    return child ? collectWidgets(child, templates, resolveTab, branchPanels, depth + 1) : []
  }))
}
const LEVELS = new Set(['h1', 'h2', 'h3', 'h4', 'p'])

const pick = (locale: BuilderLocale, fa: string | undefined, en: string | undefined) => (locale === 'fa' ? fa || en || '' : en || fa || '')
const rawItemsOf = (raw: string | undefined): unknown[] => {
  try {
    const parsed = JSON.parse(raw || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch { return [] }
}
const isItem = (entry: unknown): entry is Record<string, string> =>
  !!entry && typeof entry === 'object' && !Array.isArray(entry)
const itemsOf = (raw: string | undefined) => rawItemsOf(raw).filter(isItem)
const indexedItemsOf = (raw: string | undefined) =>
  rawItemsOf(raw).flatMap((item, at) => isItem(item) ? [{ item, at }] : [])
const keyedRows = (rows: ReturnType<typeof indexedItemsOf>) => keyedItems(rows, row => row.item)
const safeHref = (raw: string | undefined) => {
  const href = String(raw || '').trim()
  if (!href) return '#'
  if (/^\/(?!\/)[^\s<>\\]*$/.test(href) || /^#[\w-]*$/.test(href)) return href
  try {
    const url = new URL(href)
    return ['https:', 'http:', 'mailto:', 'tel:'].includes(url.protocol) ? href : '#'
  } catch { return '#' }
}

/** Plain words typed for a tab become paragraphs; nothing in them is read as markup. */
// Numbers typed with Persian or Arabic digits count like any other.
const latinDigits = (text: string) => text.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
const escapeText = (raw: string) => raw.split(/\r?\n\s*\r?\n|\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => `<p>${line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`).join('')
const SOCIAL_NAME: Record<string, string> = { telegram: 'Telegram', instagram: 'Instagram', x: 'X', youtube: 'YouTube', aparat: 'Aparat', linkedin: 'LinkedIn', whatsapp: 'WhatsApp', github: 'GitHub', email: 'Email', website: 'Website' }
const SOCIAL_PATH: Record<string, string> = {
  telegram: 'M21 4 3 11l6 2m12-9-3 16-9-7m12-9L9 13m0 0v6l3.500-3.500',
  instagram: 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm5.500-1.500h.010',
  x: 'M4 4l16 16M20 4 4 20',
  youtube: 'M3 8a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8Zm7 1.500v5l4.500-2.500L10 9.500Z',
  aparat: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 6.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5Z',
  linkedin: 'M4 9h3v11H4V9Zm1.500-5a1.700 1.700 0 1 1 0 3.400 1.700 1.700 0 0 1 0-3.400ZM10 9h3v1.600c.600-1.100 1.800-1.900 3.300-1.900 2.700 0 3.700 1.800 3.700 4.600V20h-3v-5.900c0-1.500-.500-2.500-1.800-2.500-1.400 0-2.200 1-2.200 2.500V20h-3V9Z',
  whatsapp: 'M4 20l1.300-4.200A8 8 0 1 1 8.300 18.700L4 20Zm5-11.500c0 3 2.500 5.500 5.500 5.500l1-1.500-2-1-1 1c-1-.500-1.500-1-2-2l1-1-1-2L9 8.500Z',
  github: 'M9 19c-4 1.500-4-2-6-2.500M15 21v-3.500a3 3 0 0 0-.800-2.300c2.800-.300 5.800-1.400 5.800-6.200a4.800 4.800 0 0 0-1.300-3.300 4.500 4.500 0 0 0-.100-3.300s-1.100-.300-3.500 1.300a12 12 0 0 0-6.200 0C6.500 2.100 5.400 2.400 5.400 2.400a4.500 4.500 0 0 0-.100 3.300A4.800 4.800 0 0 0 4 9c0 4.800 3 5.900 5.800 6.200A3 3 0 0 0 9 17.500V21',
  email: 'M3 6h18v12H3V6Zm0 1 9 6 9-6',
  website: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-9 9h18M12 3c2.500 2.500 3.500 5.500 3.500 9s-1 6.500-3.500 9c-2.500-2.500-3.500-5.500-3.500-9s1-6.500 3.500-9Z',
}

/** The element's own rules (advanced style), written next to it. The CSS is made of bounded numbers, listed choices and hex colours only. */
const styleTag = (id: string, adv: AdvancedStyle | undefined, clockSource = false) => { const css = advancedCss(id, adv, true, clockSource); return css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null }
const advClass = (id: string, adv: AdvancedStyle | undefined) => (adv ? ` ${[styleClass(id), widthVisibilityRule(adv.widthVisibility)?.marker, pointerClass(adv), ...(adv.classes || [])].filter(Boolean).join(' ')}` : '')

function frame(widget: BuilderWidget, ctx: Ctx, node: ReactNode, frameClass = '') {
  const style = widget.style
  const classes = ['br-widget', `br-w-${widget.type}`]
  if (style.align !== 'start') classes.push(`br-align-${style.align}`)
  if (style.tone !== 'none') classes.push('br-panel', `tone-${style.tone}`)
  if (style.hideOn && style.hideOn !== 'none') classes.push(`br-hide-${style.hideOn}`)
  if (frameClass) classes.push(frameClass)
  const css: CSSProperties = {
    textAlign: style.align,
    color: style.color || undefined,
    maxWidth: style.width ? `${style.width}%` : undefined,
    marginInline: style.width ? 'auto' : undefined,
  }
  if (widget.type === 'posts' || widget.type === 'products' || usesMediaCards(widget)) {
    const { columnsD, columnsT, columnsM, cardGap } = widget.props
    if (columnsD || columnsT || columnsM || cardGap) {
      const tracks = (value: string) => value ? `repeat(${Number(value)},minmax(0,1fr))` : undefined
      classes.push('br-grid-custom')
      Object.assign(css, {
        '--br-grid-d': tracks(columnsD), '--br-grid-t': tracks(columnsT),
        '--br-grid-m': tracks(columnsM), '--br-grid-gap': cardGap ? cardGap + 'px' : undefined,
      })
    }
  }
  if (style.paddingY) css.paddingBlock = `${style.paddingY}px`
  // Only opt participating frames into responsive overrides. The outer cell
  // already applies the requested percentage and padding inside a range.
  const ranges = widget.adv?.styleRanges
  if (ranges?.some(range => range.align)) {
    delete css.textAlign
    Object.assign(css, { '--br-frame-align': style.align })
  }
  if (style.width && ranges?.some(range => range.width)) css.maxWidth = `var(--br-range-width, ${style.width}%)`
  if (style.paddingY && ranges?.some(range => range.padding)) css.paddingBlock = `var(--br-range-padding, ${style.paddingY}px)`
  return <div className={classes.join(' ')} style={css} data-bid={ctx.nested ? undefined : widget.id}>{node}</div>
}

const radiusOf = (widget: BuilderWidget): CSSProperties | undefined =>
  widget.style.radius ? { borderRadius: `${widget.style.radius}px` } : undefined

const mediaKey = (widget: BuilderWidget, context: BuilderContext) => JSON.stringify(mediaQueryOf(widget.props, context.currentMedia))

function cardRenderer(ctx: Ctx, id: string, media = false) {
  const card = id ? ctx.loopCard(id, media) : undefined
  if (!card) return undefined
  return (values: BuilderValues) => renderNestedSections(card.sections,
    { ...ctx, values, slots: undefined, nested: true, preview: false, inCard: true })
}

function renderWidget(widget: BuilderWidget, ctx: Ctx): ReactNode {
  const { locale, landing } = ctx
  const owner = builderWidgetModule(widget)
  if (owner && ctx.modules[owner] === false) {
    return ctx.preview ? frame(widget, ctx, <div className="br-img-ph br-video-ph">{locale === 'fa' ? 'ماژول این بلوک غیرفعال است' : 'This block\'s module is turned off'}</div>) : null
  }
  const props = resolveBindings(widget, ctx.values, safeSrc)
  const imageMarker = ctx.preview && !ctx.nested && !widget.props.srcSource ? '' : undefined
  const copyKey = (field: string) => ctx.preview && !ctx.nested ? canvasTextKey(widget, locale, field) : undefined
  const itemKey = (index: number, field: string) =>
    ctx.preview && !ctx.nested ? canvasItemKey(widget.type, locale, index, field) : undefined
  const radius = radiusOf(widget)
  const artwork = hasImageSequence(widget.type) ? artworkMask(widget.style) : undefined
  const mask = artwork ? undefined : maskStyle(widget.style.mask)
  const imageProps = mask ? { className: 'br-masked', style: { ...radius, ...mask } } : { style: radius }

  switch (widget.type) {
    case 'hotspots': case 'filter-gallery': case 'toc': case 'reading-progress': case 'share-tools': case 'back-top':
    case 'panel': case 'content-switch': {
      const embedded = (id: string) => {
        const design = ctx.templates?.get(id)
        if (!design || ctx.depth >= 3 || !design.sections.length) return null
        const child: Ctx = { ...ctx, gridPath: JSON.stringify([ctx.gridPath, widget.id, id]), depth: ctx.depth + 1, nested: true, slots: undefined }
        return renderNestedSections(design.sections, child)
      }
      const node = renderInteractiveBlock({ type: widget.type, props, fa: locale === 'fa', preview: !!ctx.preview,
        artwork, images: indexedItemsOf(props.items), editRows: !!ctx.preview && !ctx.nested,
        values: ctx.values, safeHref, safeSrc, embedded })
      if (node) return frame(widget, ctx, node)
      return ctx.preview ? frame(widget, ctx, <div className="br-img-ph br-video-ph">{locale === 'fa' ? 'از پنل تنظیمات، تصویر یا قالب را انتخاب کنید' : 'Choose images or templates in the inspector'}</div>) : null
    }
    case 'dynamic-value': {
      const field = DYNAMIC_FIELDS.find(key => key === props.field) || 'title', text = entryText(ctx.values, field, props.specKey) || props.fallback || ''
      if (!text) return ctx.preview ? frame(widget, ctx, <p className="muted">دادهٔ پویا در این نمونه موجود نیست</p>) : null
      if (field === 'cover') {
        const source = safeSrc(text)
        if (!source) return null
        return frame(widget, ctx, ctx.inCard ? <CardCover key={source} source={source} {...imageProps} />
          : <img src={source} alt={ctx.values?.title || ''} {...imageProps} />)
      }
      if (isLinkField(field)) {
        const categoryLabel = locale === 'fa' ? 'مشاهدهٔ دسته‌بندی' : 'View category'
        return frame(widget, ctx, <Link href={safeHref(text)}>{props.label || (field === 'categoryUrl' ? categoryLabel : 'مشاهدهٔ محتوا')}</Link>)
      }
      const Tag = props.as === 'h1' ? 'h1' : props.as === 'h3' ? 'h3' : props.as === 'p' ? 'p' : 'h2'
      return frame(widget, ctx, <Tag>{text}</Tag>)
    }
    case 'dashboard-part': {
      if (ctx.depth > 0) return null
      const part = DASHBOARD_PARTS.find(key => key === props.part) || 'profile', node = ctx.slots?.[`dashboard-${part}`]
      return node ? frame(widget, ctx, node) : ctx.preview ? frame(widget, ctx, <p className="muted">این بخش برای کاربر یا ماژول فعلی موجود نیست</p>) : null
    }
    case 'heading': {
      const level = LEVELS.has(props.level || '') ? props.level : 'h2'
      const text = pick(locale, props.text, props.textEn)
      const Tag = level as 'h2'
      return frame(widget, ctx, text ? <Tag className="br-h" data-bld-copy={copyKey('text')}>{text}</Tag> : null)
    }
    case 'text': {
      const html = locale === 'fa' ? props.html : props.htmlEn || props.html
      return frame(widget, ctx, html ? <div className="br-rich" dangerouslySetInnerHTML={{ __html: cleanWidgetHtml(html) }} /> : null)
    }
    case 'image': {
      if (!props.src) return frame(widget, ctx, <div className="br-img-ph" data-bld-image={imageMarker} style={radius} />)
      const img = <img src={props.src} alt={props.alt || ''} loading="lazy" data-bld-image={imageMarker} {...imageProps} />
      const linked = props.href ? <Link href={safeHref(props.href)}>{img}</Link> : img
      const label = pick(locale, props.label, props.labelEn)
      return frame(widget, ctx, <figure className="br-figure">{linked}{label && props.href && <figcaption><Link className="btn btn-ghost" data-bld-copy={copyKey('label')} href={safeHref(props.href)}>{label}</Link></figcaption>}</figure>)
    }
    case 'button': {
      const primary = pick(locale, props.label, props.labelEn)
      const secondary = pick(locale, props.secondaryLabel, props.secondaryLabelEn)
      const variantClass = props.variant === 'ghost' ? 'btn btn-ghost' : props.variant === 'link' ? 'text-link' : 'btn btn-primary'
      return frame(widget, ctx, <div className="br-buttons">
        {primary && <Link className={variantClass} data-bld-copy={copyKey('label')} style={radius} href={safeHref(props.href)}>{primary}</Link>}
        {secondary && props.secondaryHref && <Link className="btn btn-ghost" data-bld-copy={copyKey('secondaryLabel')} style={radius} href={safeHref(props.secondaryHref)}>{secondary}</Link>}
      </div>)
    }
    case 'divider':
      return frame(widget, ctx, <hr className="br-hr" />, 'br-plain')
    case 'spacer': {
      const hide = widget.style.hideOn && widget.style.hideOn !== 'none' ? ` br-hide-${widget.style.hideOn}` : ''
      return <div className={`br-spacer${hide}`} data-bid={ctx.nested ? undefined : widget.id} style={{ height: `${widget.style.paddingY ? Math.max(8, widget.style.paddingY) : 64}px` }} aria-hidden="true" />
    }
    case 'video': {
      const src = safeHref(toEmbedUrl(props.url || ''))
      if (!props.url || src === '#' || !/^https:\/\//.test(src)) return ctx.preview ? frame(widget, ctx, <div className="br-img-ph br-video-ph">{locale === 'fa' ? 'نشانی ویدیو را وارد کنید' : 'Add a video URL'}</div>) : null
      return frame(widget, ctx, <div className="br-video" style={radius}>
        <LowDataEmbed src={src} title={props.title || 'Video'} allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" />
      </div>)
    }
    case 'stats':
      return frame(widget, ctx, <div className="br-stats">
        {keyedRows(indexedItemsOf(props.items)).map(({ value: { item, at }, key }) => <div className="br-stat" key={key}>
          <strong>{item.value || ''}</strong>
          <span data-bld-copy={itemKey(at, 'label')}>{pick(locale, item.label, item.labelEn)}</span>
        </div>)}
      </div>)
    case 'list': {
      const title = pick(locale, props.title, props.titleEn)
      const cards = keyedRows(indexedItemsOf(props.items)).map(({ value: { item, at }, key }) => <article className="br-card" style={radius} key={key}>
        {item.icon && <span className="br-card-icon" aria-hidden="true">{item.icon}</span>}
        <h3 data-bld-copy={itemKey(at, 'title')}>{pick(locale, item.title, item.titleEn)}</h3>
        <p data-bld-copy={itemKey(at, 'text')}>{pick(locale, item.text, item.textEn)}</p>
        {item.href && <Link className="text-link" href={safeHref(item.href)}>{locale === 'fa' ? 'بیشتر بخوانید' : 'Read more'}</Link>}
      </article>)
      return frame(widget, ctx, <>{title && <h2 className="br-h br-h-section" data-bld-copy={copyKey('title')}>{title}</h2>}<div className="br-cards">{cards}</div></>)
    }
    case 'faq': {
      const title = pick(locale, props.title, props.titleEn)
      return frame(widget, ctx, <>{title && <h2 className="br-h br-h-section" data-bld-copy={copyKey('title')}>{title}</h2>}
        <div className="br-faq">
          {keyedRows(indexedItemsOf(props.items)).map(({ value: { item, at }, key }) => <details key={key}>
            <summary data-bld-copy={itemKey(at, 'q')}>{pick(locale, item.q, item.qEn)}</summary>
            <p data-bld-copy={itemKey(at, 'a')}>{pick(locale, item.a, item.aEn)}</p>
          </details>)}
        </div>
      </>)
    }
    case 'icon-box': {
      const title = pick(locale, props.title, props.titleEn), text = pick(locale, props.text, props.textEn)
      const body = <><span className="br-iconbox-icon"><Icon name={props.icon || 'sparkles'} size={26} /></span><span className="br-iconbox-copy">{title && <strong data-bld-copy={copyKey('title')}>{title}</strong>}{text && <span data-bld-copy={copyKey('text')}>{text}</span>}</span></>
      return frame(widget, ctx, props.href && safeHref(props.href) !== '#'
        ? <Link className={`br-iconbox is-${props.layout === 'side' ? 'side' : 'top'} is-link`} style={radius} href={safeHref(props.href)}>{body}</Link>
        : <div className={`br-iconbox is-${props.layout === 'side' ? 'side' : 'top'}`} style={radius}>{body}</div>)
    }
    case 'tabs': {
      const tabs = tabRows(props.items).map(row => {
        const design = ctx.resolveTab(row.designKey, ctx.depth)
        const title = pick(locale, row.title, row.titleEn)
        if (!design) return {
          title, effect: row.effect, initial: row.initial, template: '', html: cleanWidgetHtml(escapeText(pick(locale, row.text, row.textEn))),
        }
        const child: Ctx = { ...ctx, depth: ctx.depth + 1, nested: true, slots: undefined,
          localStyles: row.blocks.length ? new Set(row.blocks.map(block => block.widget.adv)) : undefined,
          gridPath: JSON.stringify([ctx.gridPath, widget.id, row.index, row.designKey]) }
        return { title, effect: row.effect, initial: row.initial, template: row.designKey,
          content: renderNestedSections(projectTab(design, row).sections, child) }
      })
      const initial = Math.max(0, tabs.findIndex(tab => tab.initial))
      const key = JSON.stringify([props.presentation, initial, ...tabs.map(tab => [tab.title, tab.template])])
      return tabs.length ? frame(widget, ctx, <BuilderTabs key={key} tabs={tabs} initial={initial}
        deck={props.presentation === 'slides' ? deckOptions(props) : undefined}
        presentation={props.presentation} fa={locale === 'fa'} label={pick(locale, props.label, props.labelEn)} />) : null
    }
    case 'testimonials': {
      const title = pick(locale, props.title, props.titleEn)
      return frame(widget, ctx, <>{title && <h2 className="br-h br-h-section" data-bld-copy={copyKey('title')}>{title}</h2>}
        <div className="br-quotes">{keyedRows(indexedItemsOf(props.items)).map(({ value: { item, at }, key }) => {
          const quote = pick(locale, item.quote, item.quoteEn), avatar = safeSrc(item.avatar)
          return quote ? <figure className="br-quote" style={radius} key={key}>
            <blockquote data-bld-copy={itemKey(at, 'quote')}>{quote}</blockquote>
            <figcaption>
              {avatar ? <SiteImage source={avatar} requestWidth={160} alt="" loading="lazy" decoding="async" /> : <span className="br-quote-initial" aria-hidden="true">{(item.name || '؟').trim().slice(0, 1)}</span>}
              <span><strong data-bld-copy={itemKey(at, 'name')}>{item.name || ''}</strong><small data-bld-copy={itemKey(at, 'role')}>{pick(locale, item.role, item.roleEn)}</small></span>
            </figcaption>
          </figure> : null
        })}</div>
      </>)
    }
    case 'counters':
      return frame(widget, ctx, <div className="br-stats br-counters">
        {keyedRows(indexedItemsOf(props.items)).map(({ value: { item, at }, key }) => { const typed = latinDigits(String(item.value || '')).replace('٫', '.').replace(/[,٬\s]/g, ''), value = /^-?\d+(\.\d+)?$/.test(typed) ? Number(typed) : NaN; return <div className="br-stat" key={key}>
          <strong>{Number.isFinite(value) ? <BuilderCounter value={value} suffix={(item.suffix || '').slice(0, 6)} locale={locale} /> : item.value || ''}</strong>
          <span data-bld-copy={itemKey(at, 'label')}>{pick(locale, item.label, item.labelEn)}</span>
        </div> })}
      </div>)
    case 'gallery': {
      const pictures = indexedItemsOf(props.items).map(({ item, at }) => ({
        at, picture: { ...photoOptions(item), src: safeSrc(item.src), alt: item.alt || '' },
      })).filter(({ picture }) => picture.src)
      if (!pictures.length) return ctx.preview ? frame(widget, ctx, <div className="br-img-ph" style={radius} />) : null
      return frame(widget, ctx, <div className="br-gallery" style={{ ...artwork?.vars, '--br-gallery-cols': ['2', '3', '4', '5'].includes(props.columns) ? props.columns : '3' } as CSSProperties}>
        {keyedItems(pictures, row => row.picture).map(({ value: { picture, at }, key }, index) =>
          <a key={key} href={picture.src} target="_blank" rel="noopener noreferrer" style={radius}>
            <SiteImage className={artworkClass(artwork, index, picture.maskUse)} style={cropStyle(picture, artwork)}
              source={picture.src} requestWidth={640} alt={picture.alt} loading="lazy" decoding="async"
              data-bld-image={ctx.preview && !ctx.nested ? String(at) : undefined} />
          </a>)}
      </div>)
    }
    case 'accordion': {
      const rows = indexedItemsOf(props.items).filter(({ item }) => item.title)
      if (!rows.length) return null
      const group = props.single === '0' ? undefined : `acc-${widget.id}`
      return frame(widget, ctx, <div className={`br-acc is-${['lines', 'boxed'].includes(props.look) ? props.look : 'cards'} icon-${props.icon === 'plus' ? 'plus' : 'chevron'}`}>
        {keyedRows(rows).map(({ value: { item, at }, key }, index) => <details key={key} name={group} open={props.first !== '0' && index === 0}>
          <summary><span data-bld-copy={itemKey(at, 'title')}>{item.title}</span><i aria-hidden="true" /></summary>
          <div className="br-acc-body">{keyedItems(String(item.text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean)).map(({ value: line, key }) => <p key={key}>{line}</p>)}</div>
        </details>)}
      </div>)
    }
    case 'flip-box': {
      const href = props.href && safeHref(props.href) !== '#' ? safeHref(props.href) : ''
      return frame(widget, ctx, <div className={`br-flip is-${props.direction === 'vertical' ? 'vertical' : 'horizontal'} h-${['sm', 'lg'].includes(props.height) ? props.height : 'md'}`}>
        <input type="checkbox" className="br-flip-trigger" aria-label={props.backTitle || props.title || (locale === 'fa' ? 'نمایش سمت دیگر کارت' : 'Show other side')} />
        <div className="br-flip-inner" style={radius}>
          <div className="br-flip-face is-front" style={radius}><span className="br-flip-icon"><Icon name={props.icon || 'sparkles'} size={30} /></span>{props.title && <strong>{props.title}</strong>}{props.text && <span>{props.text}</span>}</div>
          <div className="br-flip-face is-back" style={radius}>{props.backTitle && <strong>{props.backTitle}</strong>}{props.backText && <span>{props.backText}</span>}{props.label && href && <Link className="btn btn-primary" href={href}>{props.label}</Link>}</div>
        </div>
      </div>)
    }
    case 'animated-headline': {
      const words = String(props.words || '').split(/\r?\n/).map((word) => word.trim()).filter(Boolean).slice(0, 8)
      const Tag = (['h1', 'h3'].includes(props.level) ? props.level : 'h2') as 'h1' | 'h2' | 'h3'
      if (!words.length && !props.before) return ctx.preview ? frame(widget, ctx, <div className="br-img-ph br-video-ph">{locale === 'fa' ? 'کلمه‌های تیتر را بنویسید' : 'Write the headline words'}</div>) : null
      return frame(widget, ctx, <Tag className="br-ah">{props.before && <span>{props.before} </span>}{words.length > 0 && <AnimatedWords words={words} effect={['slide', 'fade'].includes(props.effect) ? props.effect : 'type'} />}{props.after && <span> {props.after}</span>}</Tag>)
    }
    case 'before-after': {
      const before = safeSrc(props.before), after = safeSrc(props.after)
      if (!before || !after) return ctx.preview ? frame(widget, ctx, <div className="br-img-ph" style={radius} />) : null
      return frame(widget, ctx, <div style={radius} className="br-ba-frame"><BeforeAfter before={before} after={after} beforeLabel={props.beforeLabel || ''} afterLabel={props.afterLabel || ''} alt={props.alt || ''} start={Number(props.start) || 50} fa={locale === 'fa'} /></div>)
    }
    case 'timeline':
      return frame(widget, ctx, <ol className="br-tl">{keyedRows(indexedItemsOf(props.items)).map(({ value: { item, at }, key }) => <li key={key}>
        <span className="br-tl-dot" aria-hidden="true" />
        <div className="br-tl-card">
          {item.date && <span className="br-tl-date" data-bld-copy={itemKey(at, 'date')}>{item.date}</span>}
          {item.title && <strong data-bld-copy={itemKey(at, 'title')}>{item.title}</strong>}
          {item.text && <p data-bld-copy={itemKey(at, 'text')}>{item.text}</p>}
        </div>
      </li>)}</ol>)
    case 'team':
      return frame(widget, ctx, <ul className="br-team" style={{ ['--br-team-cols' as string]: ['2', '4'].includes(props.columns) ? props.columns : '3' }}>{keyedRows(indexedItemsOf(props.items)).map(({ value: { item, at }, key }) => {
        const photo = safeSrc(item.photo), href = item.href && safeHref(item.href) !== '#' ? safeHref(item.href) : ''
        return <li key={key} className="br-member" style={radius}>
          <span className="br-member-photo">{photo ? <img src={photo} alt="" loading="lazy" /> : <span aria-hidden="true">{(item.name || '؟').slice(0, 1)}</span>}</span>
          <span className="br-member-copy">
            {item.name && <strong data-bld-copy={itemKey(at, 'name')}>{item.name}</strong>}
            {item.role && <small data-bld-copy={itemKey(at, 'role')}>{item.role}</small>}
            {item.text && <span data-bld-copy={itemKey(at, 'text')}>{item.text}</span>}
            {href && <Link href={href}>{locale === 'fa' ? 'پروفایل' : 'Profile'}</Link>}
          </span>
        </li>
      })}</ul>)
    case 'logos': {
      const logos = itemsOf(props.items).map((item) => ({ src: safeSrc(item.src), alt: item.alt || '', href: item.href && safeHref(item.href) !== '#' ? safeHref(item.href) : '' })).filter((item) => item.src || item.alt)
      if (!logos.length) return ctx.preview ? frame(widget, ctx, <div className="br-img-ph" />) : null
      const row = (hidden: boolean) => keyedItems(logos).map(({ value: logo, key }) => { const mark = logo.src ? <img src={logo.src} alt={hidden ? '' : logo.alt} loading="lazy" /> : <span>{logo.alt}</span>; return <li key={`${hidden ? 'b' : 'a'}${key}`} aria-hidden={hidden || undefined}>{logo.href && !hidden ? <Link href={logo.href}>{mark}</Link> : mark}</li> })
      return frame(widget, ctx, <div className={`br-logos is-${['slow', 'fast'].includes(props.speed) ? props.speed : 'normal'}`}>{props.title && <p className="br-logos-title">{props.title}</p>}<div className="br-logos-window"><ul className="br-logos-track">{row(false)}{row(true)}</ul></div></div>)
    }
    case 'marquee': {
      const words = String(props.text || '').split(/\r?\n/).map((word) => word.trim()).filter(Boolean).slice(0, 12)
      if (!words.length) return null
      const mark = props.separator === 'star' ? '✦' : props.separator === 'slash' ? '/' : '•'
      const line = (hidden: boolean) => <span className="br-mq-run" aria-hidden={hidden || undefined}>{keyedItems(words).map(({ value: word, key }) => <span key={key}>{word}<i aria-hidden="true">{mark}</i></span>)}</span>
      return frame(widget, ctx, <div className={`br-mq is-${['slow', 'fast'].includes(props.speed) ? props.speed : 'normal'} size-${['sm', 'lg'].includes(props.size) ? props.size : 'md'}`}><div className="br-mq-track">{line(false)}{line(true)}</div></div>)
    }
    case 'steps':
      return frame(widget, ctx, <ol className={`br-steps is-${props.layout === 'column' ? 'column' : 'row'}`}>
        {keyedRows(indexedItemsOf(props.items)).map(({ value: { item, at }, key }, index) => <li key={key}>
          <span className="br-step-no num" aria-hidden="true">{(index + 1).toLocaleString(locale === 'fa' ? 'fa-IR' : 'en-US')}</span>
          <div>{item.title && <strong data-bld-copy={itemKey(at, 'title')}>{item.title}</strong>}{item.text && <p data-bld-copy={itemKey(at, 'text')}>{item.text}</p>}</div>
        </li>)}
      </ol>)
    case 'comparison': {
      const names = String(props.names || '').split(/\r?\n/).map((name) => name.trim()).filter(Boolean).slice(0, 4)
      const highlight = Number(props.highlight) || 0
      const cell = (value: string) => value === 'yes' ? <span className="br-cmp-yes" role="img" aria-label={locale === 'fa' ? 'دارد' : 'Yes'}>✓</span> : value === 'no' ? <span className="br-cmp-no" role="img" aria-label={locale === 'fa' ? 'ندارد' : 'No'}>—</span> : value
      return frame(widget, ctx, <div className="br-cmp-wrap"><table className="br-cmp">
        <thead><tr><th scope="col"><span className="sr-only">{locale === 'fa' ? 'ویژگی' : 'Feature'}</span></th>{keyedItems(names).map(({ value: name, key }, index) => <th scope="col" key={key} className={highlight === index + 1 ? 'is-pick' : undefined}>{name}</th>)}</tr></thead>
        <tbody>{keyedItems(itemsOf(props.items)).map(({ value: row, key }) => <tr key={key}><th scope="row">{row.feature}</th>{keyedItems(names).map(({ key: cellKey }, at) => <td key={cellKey} className={highlight === at + 1 ? 'is-pick' : undefined}>{cell(row[`v${at + 1}`] || '')}</td>)}</tr>)}</tbody>
      </table></div>)
    }
    case 'video-box': {
      const src = safeHref(toEmbedUrl(props.url || ''))
      if (!props.url || src === '#' || !/^https:\/\//.test(src)) return ctx.preview ? frame(widget, ctx, <div className="br-img-ph br-video-ph">{locale === 'fa' ? 'نشانی ویدیو را وارد کنید' : 'Add a video URL'}</div>) : null
      return frame(widget, ctx, <div style={radius} className="br-vb-frame"><VideoBox src={src} cover={safeSrc(props.cover)} title={props.title || ''} text={props.text || ''} fa={locale === 'fa'} /></div>)
    }
    case 'alert': {
      const tone = ['success', 'warning', 'danger'].includes(props.tone) ? props.tone : 'info'
      const href = props.href && safeHref(props.href) !== '#' ? safeHref(props.href) : ''
      return frame(widget, ctx, <div className={`br-alert is-${tone}`} role="note" style={radius}><span className="br-alert-icon" aria-hidden="true"><Icon name={tone === 'success' ? 'check' : tone === 'info' ? 'bell' : 'shield'} size={20} /></span><div>{props.title && <strong data-bld-copy={copyKey('title')}>{props.title}</strong>}{props.text && <p data-bld-copy={copyKey('text')}>{props.text}</p>}{props.label && href && <Link data-bld-copy={copyKey('label')} href={href}>{props.label}</Link>}</div></div>)
    }
    case 'rating': {
      const value = Math.max(0, Math.min(5, Number(props.value) || 0))
      const shown = value.toLocaleString(locale === 'fa' ? 'fa-IR' : 'en-US')
      return frame(widget, ctx, <div className="br-rating" role="img" aria-label={locale === 'fa' ? `امتیاز ${shown} از ۵` : `Rated ${shown} out of 5`}>
        <span className="br-stars" style={{ ['--br-rate' as string]: `${value * 20}%` }} aria-hidden="true" />
        <b className="num" aria-hidden="true">{shown}</b>{props.count && <small aria-hidden="true">{props.count}</small>}{props.label && <span aria-hidden="true">{props.label}</span>}
      </div>)
    }
    case 'slides': {
      const editing = !!ctx.preview && !ctx.nested
      const slides = indexedItemsOf(props.items).map(({ item, at }) => ({
        ...photoOptions(item), src: safeSrc(item.src),
        eyebrow: pick(locale, item.eyebrow, item.eyebrowEn), title: pick(locale, item.title, item.titleEn),
        text: pick(locale, item.text, item.textEn), label: pick(locale, item.label, item.labelEn), href: safeHref(item.href),
        label2: pick(locale, item.label2, item.label2En), href2: safeHref(item.href2),
        ...(editing && { sourceIndex: at }),
      })).filter(slide => slide.src || slide.title)
      if (!slides.length) return ctx.preview ? frame(widget, ctx, <div className="br-img-ph" style={radius} />) : null
      return frame(widget, ctx, <BuilderSlides artwork={artwork} slides={slides} editing={editing} effect={props.effect || 'slide'}
        autoplay={Number(props.autoplay) || 0} height={props.height || 'md'}
        overlay={props.overlay || 'soft'} align={props.align || 'start'} fa={locale === 'fa'} />, 'br-slides-frame')
    }
    case 'carousel': {
      const slides = indexedItemsOf(props.items).map(({ item, at }) => ({
        at, slide: {
          ...photoOptions(item), src: safeSrc(item.src), alt: item.alt || '',
          title: pick(locale, item.title, item.titleEn), href: item.href && safeHref(item.href) !== '#' ? safeHref(item.href) : '',
        },
      })).filter(({ slide }) => slide.src)
      if (!slides.length) return ctx.preview ? frame(widget, ctx, <div className="br-img-ph" style={radius} />) : null
      return frame(widget, ctx, <div className="br-carousel" style={artwork?.vars as CSSProperties} role="region" aria-roledescription="carousel" aria-label={locale === 'fa' ? 'اسلایدر تصویر' : 'Image carousel'} tabIndex={0}>
        {keyedItems(slides, row => row.slide).map(({ value: { slide, at }, key }, index) => {
          const picture = <><img className={artworkClass(artwork, index, slide.maskUse)} style={cropStyle(slide, artwork)}
            src={slide.src} alt={slide.alt} loading={index ? 'lazy' : 'eager'}
            data-bld-image={ctx.preview && !ctx.nested ? String(at) : undefined} />{slide.title && <span>{slide.title}</span>}</>
          return slide.href ? <Link key={key} className="br-slide" style={radius} href={slide.href}>{picture}</Link>
            : <div key={key} className="br-slide" style={radius}>{picture}</div>
        })}
      </div>)
    }
    case 'pricing': {
      const title = pick(locale, props.title, props.titleEn)
      return frame(widget, ctx, <>{title && <h2 className="br-h br-h-section" data-bld-copy={copyKey('title')}>{title}</h2>}
        <div className="br-pricing">{keyedRows(indexedItemsOf(props.items)).map(({ value: { item, at }, key }) => { const name = pick(locale, item.title, item.titleEn); const label = pick(locale, item.label, item.labelEn); return name ? <article className={`br-price${item.featured === '1' ? ' is-featured' : ''}`} style={radius} key={key}>
          <h3 data-bld-copy={itemKey(at, 'title')}>{name}</h3>
          <p className="br-price-amount"><strong>{pick(locale, item.price, item.priceEn)}</strong>{pick(locale, item.period, item.periodEn) && <small>{pick(locale, item.period, item.periodEn)}</small>}</p>
          <ul>{pick(locale, item.features, item.featuresEn).split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(0, 12).map((line, row) => <li key={row}>{line}</li>)}</ul>
          {label && <Link className={item.featured === '1' ? 'btn btn-primary' : 'btn btn-ghost'} href={safeHref(item.href)} data-bld-copy={itemKey(at, 'label')}>{label}</Link>}
        </article> : null })}</div>
      </>)
    }
    case 'countdown': {
      const title = pick(locale, props.title, props.titleEn)
      if (!Number.isFinite(Date.parse(props.until || ''))) return ctx.preview ? frame(widget, ctx, <div className="br-img-ph br-video-ph">{locale === 'fa' ? 'تاریخ شمارش معکوس را تعیین کنید' : 'Set the countdown date'}</div>) : null
      const hide = props.expiry === 'hide'
      const label = pick(locale, props.label, props.labelEn).trim()
      const href = safeHref(props.href)
      const done = hide && ctx.preview
        ? (locale === 'fa' ? 'شمارش پایان یافته و بلوک برای بازدیدکنندگان مخفی است.' : 'Expired. This block is hidden from visitors.')
        : pick(locale, props.done, props.doneEn)
      return frame(widget, ctx, <BuilderCountdown title={title} until={props.until} done={done} locale={locale} hide={hide && !ctx.preview}>
        {props.expiry === 'button' && label && href !== '#' && <Link className="btn btn-primary" href={href}>{label}</Link>}
      </BuilderCountdown>)
    }
    case 'social':
      return frame(widget, ctx, <ul className="br-social">
        {keyedItems(itemsOf(props.items)).map(({ value: item, key }) => { const network = (SOCIAL_NETWORKS as readonly string[]).includes(item.network) ? item.network : 'website'; const href = network === 'email' && item.href && !/^mailto:/.test(item.href) ? `mailto:${item.href}` : item.href; return href && safeHref(href) !== '#' ? <li key={key}><a href={safeHref(href)} target="_blank" rel="noopener noreferrer me" aria-label={SOCIAL_NAME[network] || network} title={SOCIAL_NAME[network] || network}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={SOCIAL_PATH[network] || SOCIAL_PATH.website} /></svg></a></li> : null })}
      </ul>)
    case 'progress':
      return frame(widget, ctx, <div className="br-progress">
        {keyedRows(indexedItemsOf(props.items)).map(({ value: { item, at }, key }) => { const value = Math.max(0, Math.min(100, Math.round(Number(latinDigits(item.value || '').replace('٫', '.')) || 0))); const label = pick(locale, item.label, item.labelEn); return <div className="br-bar" key={key}>
          <div className="br-bar-head"><span data-bld-copy={itemKey(at, 'label')}>{label}</span><b className="num">{value.toLocaleString(locale === 'fa' ? 'fa-IR' : 'en-US')}٪</b></div>
          <div className="br-bar-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-label={label || (locale === 'fa' ? 'پیشرفت' : 'Progress')}><span style={{ inlineSize: `${value}%` }} /></div>
        </div> })}
      </div>)
    case 'html': {
      if (props.advanced === '1') return frame(widget, ctx, <AdvancedCode html={props.html || ''} css={props.css || ''} js={props.js || ''} className="br-rich" />)
      return frame(widget, ctx, <div className="br-rich" dangerouslySetInnerHTML={{ __html: cleanWidgetHtml(props.html) }} />, 'br-plain')
    }
    case 'component': {
      const def = ctx.components?.get(props.componentId || '')
      if (!def) return ctx.preview ? <div className="br-widget muted" data-bid={ctx.nested ? undefined : widget.id}>{locale === 'fa' ? 'کامپوننت انتخاب نشده یا حذف شده است' : 'Component not found'}</div> : null
      const instance = `${def.id}-${widget.id}`.replace(/[^a-zA-Z0-9_-]/g, '')
      const css = componentCss(def), script = componentScript(def, instance)
      return frame(widget, ctx, <>
        {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
        <div className={`cc-root ${def.id}`} data-cc-instance={instance} dangerouslySetInnerHTML={{ __html: ((html) => def.package ? sanitizePackageComponent(def.package, html) : html)(renderComponentHtml(def, componentValues(def, props.values), { brand: ctx.brand || '', locale })) }} />
        {script && <ComponentScript code={script} />}
      </>)
    }
    case 'template': {
      const doc = ctx.templates?.get(props.templateId || '')
      if (!doc || ctx.depth >= 3) return ctx.preview ? <div className="br-widget muted" data-bid={ctx.nested ? undefined : widget.id}>{locale === 'fa' ? 'قالب پیدا نشد' : 'Template not found'}</div> : null
      const child: Ctx = { ...ctx, gridPath: JSON.stringify([ctx.gridPath, widget.id]), depth: ctx.depth + 1, nested: true }
      const hide = widget.style.hideOn && widget.style.hideOn !== 'none' ? ` br-hide-${widget.style.hideOn}` : ''
      return <div className={`br-template${hide}`} data-bid={ctx.nested ? undefined : widget.id}>{renderNestedSections(doc.sections, child)}</div>
    }
    case 'hero': {
      const title = pick(locale, props.title, props.titleEn)
      const text = pick(locale, props.text, props.textEn)
      const label = pick(locale, props.label, props.labelEn)
      const secondary = pick(locale, props.secondaryLabel, props.secondaryLabelEn)
      const eyebrow = pick(locale, props.eyebrow, props.eyebrowEn)
      return frame(widget, ctx, <div className="br-hero" data-bld-image={props.src ? undefined : imageMarker}>
        <div className="br-hero-copy">
          {eyebrow && <span className="br-eyebrow" data-bld-copy={copyKey('eyebrow')}>{eyebrow}</span>}
          {title && <h1 className="br-h br-hero-title" data-bld-copy={copyKey('title')}>{title}</h1>}
          {text && <p className="br-lead" data-bld-copy={copyKey('text')}>{text}</p>}
          <div className="br-buttons">
            {label && <Link className="btn btn-primary" data-bld-copy={copyKey('label')} style={radius} href={safeHref(props.href)}>{label}</Link>}
            {secondary && props.secondaryHref && <Link className="btn btn-ghost" data-bld-copy={copyKey('secondaryLabel')} style={radius} href={safeHref(props.secondaryHref)}>{secondary}</Link>}
          </div>
        </div>
        {props.src && <div className="br-hero-art"><img src={props.src} alt={props.alt || ''} loading="eager" data-bld-image={imageMarker} {...imageProps} /></div>}
      </div>)
    }
    case 'cta': {
      const title = pick(locale, props.title, props.titleEn)
      const text = pick(locale, props.text, props.textEn)
      const label = pick(locale, props.label, props.labelEn)
      return frame(widget, ctx, <div className="br-cta" style={radius}>
        {title && <h2 className="br-h" data-bld-copy={copyKey('title')}>{title}</h2>}
        {text && <p data-bld-copy={copyKey('text')}>{text}</p>}
        {label && <Link className="btn btn-primary" data-bld-copy={copyKey('label')} style={radius} href={safeHref(props.href)}>{label}</Link>}
      </div>)
    }
    case 'plans': {
      const title = pick(locale, props.title, props.titleEn)
      const limit = Number(props.limit) || 3
      if (!landing?.plans.length) return ctx.preview ? frame(widget, ctx, <div className="br-img-ph br-video-ph">{locale === 'fa' ? 'پلن فعالی وجود ندارد' : 'No active plans yet'}</div>) : null
      return frame(widget, ctx, <>{title && <h2 className="br-h br-h-section">{title}</h2>}
        <PlanCards plans={landing.plans.slice(0, limit)} tomanRate={landing.tomanRate} showWallet={false} showCurrencySwitch />
      </>)
    }
    case 'posts':
    case 'products': {
      if (props.paging !== 'server' && !ctx.preview) {
        const rows = widget.type === 'posts'
          ? ctx.posts.get(postQueryKey(postQueryOf(widget, ctx.context)))
          : ctx.products.get(productQueryKey(productQueryOf(widget, ctx.context)))
        if (!rows?.length) return null
      }
      return frame(widget, ctx, <FeedGrid widget={widget} kind={widget.type} locale={locale}
        path={ctx.gridPath} context={ctx.context} preview={ctx.preview} renderCard={cardRenderer(ctx, props.cardId)} alternate={cardRenderer(ctx, props.alternateCardId)}
        posts={ctx.posts} products={ctx.products} />)
    }
    case 'hosting': return frame(widget, ctx, <BuilderHosting group={props.group || 'all'} title={props.title || ''} locale={locale} />)
    case 'media': {
      const title = pick(locale, props.title, props.titleEn)
      const feed = ctx.media.get(mediaKey(widget, ctx.context))
      const fa = locale === 'fa'
      const section = mediaModule(props.source || '')
      if (ctx.preview && !feed?.items.length && props.relation && props.relation !== 'all') {
        return frame(widget, ctx, <div role="status" className="br-img-ph br-video-ph">{fa
          ? 'اثر مرتبطی پیدا نشد. صفحهٔ نمونه، نوع ارتباط و انتخاب‌های فهرست را بررسی کنید.'
          : 'No related items found. Check the sample page, relationship and selected items.'}</div>)
      }
      if (ctx.preview && !feed?.items.length && props.entries) {
        return frame(widget, ctx, <div role="status" className="br-img-ph br-video-ph">{fa
          ? 'موردی برای نمایش باقی نمانده است. انتخاب‌ها و منبع فهرست را بررسی کنید.'
          : 'No items to display. Check the selection and source.'}</div>)
      }
      if (!feed?.items.length) return ctx.preview ? frame(widget, ctx, <div className="br-img-ph br-video-ph">{fa ? 'هنوز محتوایی برای این فهرست منتشر نشده' : 'Nothing published for this feed yet'}</div>) : null
      const href = props.moreMode === 'custom' ? safeHref(props.moreHref) : '/' + section
      const more = props.moreMode === 'hidden' || href === '#' ? null : {
        href, label: pick(locale, props.moreLabel, props.moreLabelEn),
      }
      if (usesMediaCards(widget)) {
        return frame(widget, ctx, <MediaLoop widget={widget} feed={feed} title={title} more={more} fa={fa}
          preview={ctx.preview} resolve={id => cardRenderer(ctx, id, true)} />)
      }
      return frame(widget, ctx, <div className={`md-page md-embed md-${section}`}>
        <MediaListLayout title={title} more={more} fa={fa} props={props} native>
          {feed.kind === 'tracks' && <div className="mu-panel"><TrackList tracks={toPlayerTracks(feed.items, fa)} chart={props.source === 'music-top'} /></div>}
          {feed.kind === 'albums' && <Slider className="md-rail">{feed.items.map((album) => <AlbumCard key={album.id} album={album} fa={fa} />)}</Slider>}
          {feed.kind === 'titles' && <Slider className="md-rail">{feed.items.map((item, i) => <PosterCard key={item.id} item={item} fa={fa} rank={props.source === 'cinema-top' ? i + 1 : undefined} />)}</Slider>}
          {feed.kind === 'software' && <div className="hp-software-grid">{feed.items.map(item => <SoftwareCard key={item.id} item={item} fa={fa} />)}</div>}
          {feed.kind === 'games' && <Slider className="md-rail">{feed.items.map((game) => <GameCard key={game.id} game={game} fa={fa} />)}</Slider>}
        </MediaListLayout>
      </div>)
    }
    case 'vip-cta': {
      const fa = locale === 'fa'
      const title = pick(locale, props.title, props.titleEn) || (fa ? 'همه چیز، بدون محدودیت' : 'Everything. No limits.')
      const text = pick(locale, props.text, props.textEn) || (fa ? 'فیلم، سریال، موزیک، بازی و مطالب ویژه به‌همراه قیمت مخصوص اعضا.' : 'Films, series, music, games and premium articles — plus member prices.')
      const label = pick(locale, props.label, props.labelEn) || (fa ? 'مشاهده پلن‌های VIP' : 'See VIP plans')
      return frame(widget, ctx, <aside className="vip-strip" style={radius}>
        <span className="vip-strip-crown" aria-hidden="true">♛</span>
        <div><b>{title}</b><p>{text}</p></div>
        <Link href="/vip" className="btn vip-btn">{label}</Link>
      </aside>)
    }
    case 'network': {
      const title = pick(locale, props.title, props.titleEn)
      const text = pick(locale, props.text, props.textEn)
      return frame(widget, ctx, <div className="br-network">
        <div className="br-network-copy">
          {title && <h2 className="br-h">{title}</h2>}
          {text && <p>{text}</p>}
          <Link className="btn btn-primary" href="/plans">{locale === 'fa' ? 'مشاهده پلن‌ها' : 'See plans'}</Link>
        </div>
        <NetworkGlobe count={landing?.locations.length || 0} label={locale === 'fa' ? 'موقعیت سرور' : 'Server locations'} brand="MOBOCOMCMS" />
      </div>)
    }
    case 'form': {
      const form = (landing?.forms || []).find((entry) => entry.slug === props.slug) || (props.slug ? undefined : landing?.forms[0])
      if (!form) return ctx.preview ? frame(widget, ctx, <div className="br-img-ph br-video-ph">{locale === 'fa' ? 'فرم منتشرشده‌ای با این شناسه پیدا نشد' : 'No published form with this ID'}</div>) : null
      const title = pick(locale, props.title, props.titleEn)
      const placement = formPlacement(form, props.formAppearance)
      const fieldStyles = props.slug === form.slug ? fieldPresentation(props.formFields, form.slug) : undefined
      return frame(widget, ctx, <>{title && <h2 className="br-h br-h-section">{title}</h2>}<PublicForm form={placement.form} fieldStyles={fieldStyles} /></>, placement.frameClass)
    }
    case 'nav': {
      if (props.menuSource === 'section') {
        return frame(widget, ctx, <SectionBarSlot section={menuSection(props.menuSection)} />)
      }
      if (props.menuSource && props.menuSource !== 'legacy') {
        const pages = menuNeedsPages(props) ? (ctx.nav || []).map(entry => ({
          href: '/p/' + entry.slug, label: pick(locale, entry.title, entry.titleEn),
        })) : []
        const panels = ctx.branchPanels(widget).flatMap(({ target, templateId, width, after }) => {
          const design = ctx.resolveTab(templateId, ctx.depth, true)
          if (!design) return []
          const child: Ctx = { ...ctx, depth: ctx.depth + 1, nested: true, slots: undefined,
            gridPath: JSON.stringify([ctx.gridPath, widget.id, target, templateId]) }
          const content = <div className="br-page" data-builder-menu-content="">{renderNestedSections(design.sections, child)}</div>
          return [{ target, width, after, content }]
        })
        const { menuPanels: _assignments, ...appearance } = props
        return frame(widget, ctx, <SiteMenu props={appearance} panels={panels} pages={pages} locale={locale} preview={ctx.preview} />)
      }
      const links = [
        { href: '/', label: locale === 'fa' ? 'خانه' : 'Home' },
        ...(ctx.modules.vpn !== false ? [{ href: '/plans', label: locale === 'fa' ? 'پلن‌ها' : 'Plans' }] : []),
        ...(ctx.modules.store !== false ? [{ href: '/products', label: locale === 'fa' ? 'فروشگاه' : 'Shop' }] : []),
        ...(ctx.modules.journal !== false ? [{ href: '/blog', label: locale === 'fa' ? 'مجله' : 'Journal' }] : []),
        ...(ctx.nav || []).map((entry) => ({ href: `/p/${entry.slug}`, label: pick(locale, entry.title, entry.titleEn) })),
      ]
      return frame(widget, ctx, <nav className="br-nav" aria-label={locale === 'fa' ? 'منوی صفحه' : 'Page menu'}>
        <Link href="/" className="br-nav-brand">HAPP<span>VPN</span></Link>
        <div className="br-nav-links">
          {links.map((link) => <Link key={link.href + link.label} href={link.href}>{link.label}</Link>)}
        </div>
      </nav>)
    }
    case 'site-header':
      return frame(widget, ctx, <SiteHeader theme={ctx.theme} navPages={ctx.nav || []} />, 'br-plain br-site-chrome')
    case 'site-footer':
      return frame(widget, ctx, <SiteFooter navPages={ctx.nav || []} />, 'br-plain br-site-chrome')
    default: {
      if (!SLOT_TYPES.has(widget.type)) return null
      if (widget.type === 'surface-content' && ctx.depth > 0) return null
      const slot = ctx.slots?.[widget.type as SlotWidgetType]
      if (slot) return frame(widget, ctx, slot, widget.type === 'content' || widget.type === 'post-footer' ? 'br-slot journal-post-col' : 'br-slot')
      const product = widget.type.startsWith('product-')
      return ctx.preview ? frame(widget, ctx, <div className="br-img-ph br-video-ph">{product
        ? (locale === 'fa' ? `«${WIDGET_NAME_FA[widget.type] || widget.type}» — در صفحهٔ محصول پر می‌شود` : `${widget.type} — filled on product pages`)
        : (locale === 'fa' ? `«${WIDGET_NAME_FA[widget.type] || widget.type}» — در صفحهٔ مقاله پر می‌شود` : `${widget.type} — filled on article pages`)}</div>) : null
    }
  }
}

const WIDGET_NAME_FA: Record<string, string> = {
  'post-header': 'هدر پست', 'post-cover': 'کاور پست', content: 'متن مقاله', 'post-footer': 'انتهای پست',
  'product-hero': 'بالای محصول', 'product-gallery': 'گالری محصول', 'product-info': 'مشخصات محصول',
  'product-purchase': 'باکس خرید', 'product-usp': 'مزایای خرید', 'product-tabs': 'تب‌های محصول',
}

function renderNestedSections(sections: BuilderSection[], ctx: Ctx) {
  const clocks = sectionClocks(sections)
  const items = sections.map(section => renderSection(section, ctx, section.id, true, clocks?.sources.get(section.id)))
  return clocks ? <div className="br-clock-scope" style={clocks.style}>{items}</div> : items
}

function renderSection(section: BuilderSection, ctx: Ctx, key: string, nestedSection = false, clock?: string): ReactNode {
  const nested = nestedSection || !!ctx.nested
  const style: CSSProperties = { paddingBlock: `${section.style.paddingY}px` }
  if (section.adv?.styleRanges?.some(range => range.padding)) {
    style.paddingBlock = `var(--br-range-padding, ${section.style.paddingY}px)`
  }
  if (section.style.bg) style.background = section.style.bg
  // Preserve existing same-site and HTTP(S) images. Never interpolate CSS string delimiters.
  if (section.style.bgImage && /^(?:\/(?!\/)|https?:\/\/)/i.test(section.style.bgImage) &&
      !/["\\\u0000-\u001f\u007f]/.test(section.style.bgImage)) {
    style.backgroundImage = `url("${section.style.bgImage}")`
    style.backgroundSize = 'cover'
    style.backgroundPosition = 'center'
    style.backgroundBlendMode = 'multiply'
  }
  const classes = ['br-section']
  if (section.style.layers?.length) classes.push('br-layered')
  if (section.adv?.timing?.timeline === 'section' || section.columns.some(column =>
    column.adv?.timing?.timeline === 'section' || column.widgets.some(widget => widget.adv?.timing?.timeline === 'section')
  )) classes.push('br-section-clock')
  if (clock) {
    const viewTimelineName = classes.includes('br-section-clock') ? '--br-section, ' + clock : clock
    Object.assign(style, { viewTimelineName })
  }
  if (section.adv) classes.push(advClass(section.id, section.adv).trim())
  if (section.style.tone !== 'none') classes.push(`br-tone-${section.style.tone}`)
  if (section.style.hideOn && section.style.hideOn !== 'none') classes.push(`br-hide-${section.style.hideOn}`)
  const width = section.style.width || 'boxed'
  const valign = section.style.valign || 'start'
  // Nested (template) sections keep their markup but drop the ids used by the editor,
  // so clicks select the template block instead of sections that are not in this doc.
  return <section id={nested ? undefined : section.anchor || undefined} className={classes.join(' ')} style={style} data-sid={nested ? undefined : section.id} key={key}>
    {styleTag(section.id, section.adv, !!clock)}
    {section.style.layers?.length ? <SectionBackgrounds layers={section.style.layers} locale={ctx.locale} /> : null}
    {section.style.edges?.top && <EdgeDecoration edge={section.style.edges.top} side="top" />}
    {section.style.edges?.bottom && <EdgeDecoration edge={section.style.edges.bottom} side="bottom" />}
    <div className={`br-container br-width-${width}`} style={section.style.widthPct ? { inlineSize: `min(${section.style.widthPct}%, 100% - 1.5rem)` } : undefined}>
      <div className={`br-cols br-valign-${valign}${section.style.gap ? ` br-gap-${section.style.gap}` : ''}${section.style.stackM === 'keep' ? ' br-keep-m' : ''}${section.style.reverseM ? ' br-rev-m' : ''}`}>
        {section.columns.map(column => <div className={`br-col${flowClass(column.layout)}${advClass(column.id, column.adv)}`}
          style={{ flex: `${column.width} 1 0%`, ...trackStyle(column.layout) }} data-cid={nested ? undefined : column.id} key={column.id}>
          {styleTag(column.id, column.adv)}
          {renderLayoutItems(layoutItems(column), column.layout, !nested && !!ctx.preview, widget => {
            // Copies can share local IDs. Different appearances must never share a CSS selector.
            const id = widget.adv && ctx.localStyles?.has(widget.adv)
              ? 'panel-' + createHash('sha256').update(JSON.stringify(widget.adv)).digest('hex').slice(0, 24)
              : widget.id
            return {
              className: advClass(id, widget.adv),
              content: <>{styleTag(id, widget.adv)}{renderWidget(widget, ctx)}</>,
            }
          })}
        </div>)}
      </div>
    </div>
  </section>
}

function renderCode(code: BuilderCode): ReactNode {
  if (code.advanced) return <AdvancedCode html={code.html} css={code.css} js={code.js} className="br-page" />
  return <div className="br-page">
    {code.css && <style>{sanitizeWidgetCss(code.css)}</style>}
    {code.html && <div className="br-rich" dangerouslySetInnerHTML={{ __html: cleanWidgetHtml(code.html) }} />}
  </div>
}

/**
 * `preview` shows placeholders for empty blocks (admin live preview only).
 * `editable={false}` renders a document that is not the one being edited (e.g. a
 * post layout template) without editor ids, so preview clicks cannot select it.
 */
export default async function BuilderRenderer({ doc: storedDoc, locale, data, slots, entryValues, values = entryValues, preview, preserveListing, dashboardGuard: DashboardGuard, editable = true, context = {} }: {
  doc: BuilderDoc
  locale: BuilderLocale
  data?: LandingData
  slots?: BuilderSlots
  values?: BuilderValues
  preview?: boolean
  /** Only a detail owner that resolved an actual entry supplies these public fields. */
  entryValues?: BuilderValues
  preserveListing?: boolean
  dashboardGuard?: ComponentType<{ choices: (DashboardPart | 'all')[][]; children: ReactNode }>
  editable?: boolean
  context?: BuilderContext
}) {
  // Stored track/album links get their final address here, so visitors are not sent through a redirect.
  const [canonical, modules, settings] = await Promise.all([withCanonicalContentLinks(storedDoc), getModuleStates(), getBuilderKit(!!preview)])
  const resolveStyles = styleResolver(settings.styles ?? [], settings.styleBreakpoints)
  const resolveQueries = queryResolver(settings.queries)
  const now = builderDisplayTime()
  // Shared caches contain raw designs only. Filter before collecting widget data,
  // including linked templates and cards whose parent has no condition of its own.
  const needsAudience = canonical.sections.some(section => section.display?.audience ||
    section.columns.some(column => column.display?.audience ||
      column.widgets.some(widget => widget.display?.audience || linkedTemplates(widget).length || loopCardIds(widget).length)))
  const audience = needsAudience ? await builderAudience() : 'guest'
  const visible = (design: BuilderDoc) => resolveQueries(resolveStyles(visibleDesign(design, locale, modules, now, entryValues, audience)))
  // Resolve linked styles before choosing a slot. A hidden or missing slot must not swallow native results.
  const resolved = visible(canonical)
  if ((preserveListing || DashboardGuard) && resolved.mode !== 'builder') return slots?.['surface-content']
  // Decide between the whole overview and its parts only after applying audience rules and linked styles.
  const doc = DashboardGuard ? dashboardSurfaceDoc(resolved) : preserveListing ? ownerSurfaceDoc(resolved, 'listing') : resolved
  const kit = kitCss(settings)
  if (doc.mode === 'code') return <>{kit && <style>{kit}</style>}{renderCode(doc.code)}</>

  const { registry, templates, loopCard, resolveTab, branchPanels, components, brand, landingWidgets, needsNav, needsTheme, postQueries, productQueries, mediaQueries } = await widgetInputs(doc, locale, context, visible, modules)
  const deadline = preview ? undefined : nextDisplayChange(canonical, registry, now)

  const [landing, navPages, theme, postResults, productResults, mediaResults] = await Promise.all([
    data ?? (landingWidgets.size ? getBuilderLandingData(landingWidgets) : null),
    needsNav ? getPublicNavigationPages() : null,
    needsTheme ? getServerTheme() : 'dark',
    Promise.all([...postQueries].map(async ([key, q]) => [key, await getBuilderPosts(q)] as const)),
    Promise.all([...productQueries].map(async ([key, q]) => [key, await getBuilderProducts(q)] as const)),
    Promise.all([...mediaQueries].map(async ([key, q]) => [key, await getBuilderMedia(q.source, q.limit, q.selection, q.related)] as const)),
  ])

  const ctx: Ctx = {
    locale, landing, templates, loopCard, resolveTab, branchPanels, components, brand, depth: 0, slots, values, nav: navPages, preview, nested: !editable, context,
    posts: new Map(postResults), products: new Map(productResults), media: new Map(mediaResults), theme: String(theme || 'dark'), modules,
  }
  // The pointer script loads only for a page (or a template it uses) that asks for a pointer effect.
  const pointer = [doc, ...(templates ? [...templates.values()] : [])].some((entry) => JSON.stringify(entry.sections).includes('"pointer":'))
  const clocks = sectionClocks(doc.sections)
  const rendered = <div className={clocks ? 'br-doc br-clock-scope' : 'br-doc'} style={clocks?.style} data-mc-page-until={deadline}>
    {kit && <style>{kit}</style>}
    {doc.sections.map((section, index) => renderSection(section, ctx, section.id || String(index), false, clocks?.sources.get(section.id)))}
    {pointer && <PointerEffects />}
  </div>
  if (DashboardGuard && !preview) return <DashboardGuard choices={dashboardPartChoices(doc)}>{rendered}</DashboardGuard>
  return preserveListing && !docHasSlotWidget(doc, 'surface-content')
    ? <>{rendered}{slots?.['surface-content']}</> : rendered
}

async function widgetInputs(doc: BuilderDoc, locale: BuilderLocale, context: BuilderContext, visible: (design: BuilderDoc) => BuilderDoc, modules: Record<string, boolean>) {
  const ownWidgets = doc.sections.flatMap((section) => section.columns.flatMap((column) => column.widgets))
  const needsTemplates = ownWidgets.some(widget => linkedTemplates(widget).length || loopCardIds(widget).length)
  const userTemplates = needsTemplates ? await listUserTemplates() : null
  const registry = needsTemplates ? new Map([...BUNDLED_TEMPLATES, ...await withCanonicalContentLinks(userTemplates || [])]
    .map(entry => [entry.id, entry.doc] as const)) : null
  const templates = registry ? new Map([...registry].map(([id, entry]) => [id, visible(entry)] as const)) : null
  // Cards repeat with their own values. Owner rules must never make an invalid card eligible.
  const loopCard = (id: string, media = false) => {
    // The automatic media card needs no user library lookup.
    const original = registry?.get(id) ?? BUNDLED_TEMPLATES.find(item => item.id === id)?.doc
    if (!original || !isLoopTemplate(original, media)) return
    const resolved = templates?.get(id) ?? visible(original)
    return isLoopTemplate(resolved, media) ? resolved : undefined
  }
  const eligible = tabResolver(registry, retiredTemplates(userTemplates || []), doc)
  const resolveTab: TabResolver = (id, depth, menu) => {
    const source = eligible(id, depth, menu)
    if (!source || isBlankTabKey(id)) return source
    const design = templates?.get(id)
    return hasTabContent(design, modules, ref => templates?.get(ref), depth + 1) ? design : undefined
  }
  const branchPanels = await resolveBranchPanels(doc, templates, locale)
  const widgets = collectWidgets(doc, templates, resolveTab, branchPanels)
  const [components, brand] = widgets.some((widget) => widget.type === 'component')
    ? await Promise.all([
      componentRegistry(locale).then(registry => registry.components),
      getSiteConfig().then((site) => site.brand).catch(() => ''),
    ])
    : [undefined, undefined]
  const landingWidgets = new Set(widgets.map(widget => widget.type).filter(type => DYNAMIC.has(type)))
  const needsNav = widgets.some((widget) => (widget.type === 'nav' && menuNeedsPages(widget.props)) || widget.type === 'site-header' || widget.type === 'site-footer')
  const needsTheme = widgets.some((widget) => widget.type === 'site-header')

  const mediaQueries = new Map<string, NonNullable<ReturnType<typeof mediaQueryOf>>>()
  for (const widget of widgets) {
    if (widget.type !== 'media' || modules[mediaModule(widget.props.source || '')] === false) continue
    const query = mediaQueryOf(widget.props, context.currentMedia)
    if (query) mediaQueries.set(JSON.stringify(query), query)
  }
  const postQueries = new Map<string, PostQuery>()
  const productQueries = new Map<string, ProductQuery>()
  for (const widget of widgets) {
    if (widget.props.paging === 'server') continue
    if (widget.type === 'posts') { const q = postQueryOf(widget, context); postQueries.set(postQueryKey(q), q) }
    if (widget.type === 'products') { const q = productQueryOf(widget, context); productQueries.set(productQueryKey(q), q) }
  }

  return { registry, templates, loopCard, resolveTab, branchPanels, components, brand, landingWidgets, needsNav, needsTheme, postQueries, productQueries, mediaQueries }
}
