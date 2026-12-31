// Advanced style of a builder element (a block or a section): spacing per side, typography, background and
// gradient, border and corners, shadow, opacity, hover, entrance motion, phone overrides, CSS classes.
// Everything is a bounded number, a choice from a list or a hex colour, so the CSS written from it can hold
// nothing a writer typed: no free-form CSS reaches the page from here.

import { STYLE_RANGE_ALIGNS as MOBILE_ALIGNS, validateStyleRanges, validateWidthVisibility, widthVisibilityRule, type Box, type StyleRange, type WidthVisibility } from './builder-style-ranges'

export { MOBILE_ALIGNS, type Box }

export const BORDER_STYLES = ['solid', 'dashed', 'dotted'] as const
export const SHADOWS = ['sm', 'md', 'lg', 'xl', 'glow'] as const
import { KIT_REF, colorValue } from './builder-color'
import { viewportLimits, type ViewportLimits } from './grid-breakpoints'
import { gradientCss, readGradient, type Gradient } from './builder-gradient'
import { readMotionPath, type MotionPathSpec } from './builder-motion-path'
import { animationCss, readTiming, disabledDevices, onMotionDevices, type MotionTiming } from './builder-motion'

export const HOVERS = ['lift', 'zoom', 'glow', 'dim', 'tilt', 'shine', 'ring', 'float', 'press', 'colorize'] as const
export const MOTIONS = ['fade', 'up', 'down', 'start', 'end', 'zoom', 'flip', 'blur', 'rotate', 'pop'] as const
/** Motion that keeps going while the element is on the page. It moves through translate, scale and rotate, so it adds to a hover or an entrance rather than replacing it. */
export const LOOPS = ['float', 'pulse', 'breathe', 'spin', 'wiggle', 'gradient'] as const
/** A surface drawn behind or round the element: frosted glass, a moving aurora, a mesh of soft lights, a fine grid, dots, or a beam that runs round the edge. */
export const SURFACES = ['glass', 'aurora', 'mesh', 'grid', 'dots', 'beam'] as const
/** What the element's headings wear. */
export const TEXT_EFFECTS = ['gradient', 'shimmer', 'glow', 'outline'] as const
/** Scroll and pointer effects: sticking, depth while scrolling, a change while leaving the screen, and following the pointer. */
export const STICKY = ['top', 'bottom'] as const
const DEVICE_STICKY = [...STICKY, 'off'] as const
export const SCROLL_FX = ['fade', 'shrink', 'blur', 'rotate'] as const
export const POINTERS = ['tilt', 'magnet', 'spotlight'] as const
export const FONT_WEIGHTS = [300, 400, 500, 600, 700, 800, 900] as const

export const LINKED_STYLE_ID = /^(?:ls_[a-f0-9]{24}|preset_(?:card|title|panel))$/

// Each group is one override. A solid local fill must also replace an inherited gradient.
export const SHARED_GROUPS = [
  ['bg', 'bg2', 'bgAngle', 'gradient'], ['color'], ['borderWidth', 'borderStyle', 'borderColor'],
  ['radius'], ['shadow'], ['padding'], ['paddingT'], ['paddingM'],
  ['fontSize'], ['fontSizeT'], ['fontSizeM'], ['fontWeight'], ['letterSpacing'], ['lineHeight'],
] as const

export type SharedField = typeof SHARED_GROUPS[number][0]

export type AdvancedStyle = {
  linkedStyle?: string
  styleOff?: SharedField[]
  /** Outside and inside spacing in px (margins may be negative to overlap), and their phone values. */
  margin?: Box; padding?: Box; marginM?: Box; paddingM?: Box
  /** Local responsive style limits. Device visibility, grids and effects keep their own rules. */
  styleBreakpoints?: ViewportLimits
  /** Follow the kit while retaining local limits for an explicit unlink. */
  kitBreakpoints?: true
  styleRanges?: StyleRange[]
  /** Tablet values (768–1024px by default). */
  marginT?: Box; paddingT?: Box; fontSizeT?: number; alignT?: typeof MOBILE_ALIGNS[number]
  /** Typography: size in px (and on a phone), weight, line height ×100, letter spacing in tenths of a px. */
  fontSize?: number; fontSizeM?: number; fontWeight?: typeof FONT_WEIGHTS[number]; lineHeight?: number; letterSpacing?: number
  /** Background colour; with a second colour it becomes a gradient at `bgAngle` degrees. */
  bg?: string; bg2?: string; bgAngle?: number
  gradient?: Gradient
  /** Text colour. Every colour here is a hex code or a kit colour (`kit:c1` … `kit:c8`). */
  color?: string
  borderWidth?: number; borderStyle?: typeof BORDER_STYLES[number]; borderColor?: string
  /** Corner radii in px: t = top-start, r = top-end, b = bottom-end, l = bottom-start. */
  radius?: Box
  shadow?: typeof SHADOWS[number]
  /** 0–99; absent means fully opaque. */
  opacity?: number
  hover?: typeof HOVERS[number]
  timing?: MotionTiming
  motionPath?: MotionPathSpec
  motion?: typeof MOTIONS[number]
  loop?: typeof LOOPS[number]
  surface?: typeof SURFACES[number]
  sticky?: typeof STICKY[number]
  /** Distance from the screen edge while stuck, in px. */
  stickyOffset?: number
  /** Tablet and phone inherit independently. Zero overrides the desktop gap. */
  stickyT?: typeof DEVICE_STICKY[number]; stickyM?: typeof DEVICE_STICKY[number]
  stickyOffsetT?: number; stickyOffsetM?: number
  /** Depth while scrolling: px the element travels against (negative) or with (positive) the page, −60…60. */
  parallax?: number
  scrollFx?: typeof SCROLL_FX[number]
  pointer?: typeof POINTERS[number]
  textFx?: typeof TEXT_EFFECTS[number]
  headingFill?: { bg: string; bg2: string; bgAngle: number; gradient?: Gradient }
  zIndex?: number
  minHeight?: number; maxWidth?: number
  /** Height in percent of the screen (10–100), for a block, column or section that fills the view. */
  minHeightVh?: number
  alignM?: typeof MOBILE_ALIGNS[number]
  widthT?: number; widthM?: number
  minHeightT?: number; minHeightM?: number
  orderT?: number; orderM?: number
  hiddenT?: boolean
  widthVisibility?: WidthVisibility
  gapT?: number; gapM?: number
  /** Extra class names for the theme's own CSS (letters, digits, dash, underscore). */
  classes?: string[]
  /** The element's own CSS. `selector` stands for this element; declarations alone apply to it directly. */
  customCss?: string
}

const HEX = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/
const int = (value: unknown, min: number, max: number): number | null => {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : null
}
/** A size: zero, a negative or an empty value means "not set" — it is not pulled up to the smallest allowed size. */
const size = (value: unknown, min: number, max: number): number | null => { const n = int(value, 0, max); return n ? Math.max(min, n) : null }
const pick = <T extends readonly (string | number)[]>(value: unknown, list: T): T[number] | null => (list.includes(value as never) ? value as T[number] : null)
const hex = (value: unknown): string | null => (typeof value === 'string' && HEX.test(value) ? value.toLowerCase() : typeof value === 'string' && KIT_REF.test(value) ? value : null)

function box(value: unknown, min: number, max: number): Box | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  const out = { t: int(raw.t, min, max) ?? 0, r: int(raw.r, min, max) ?? 0, b: int(raw.b, min, max) ?? 0, l: int(raw.l, min, max) ?? 0 }
  return out.t || out.r || out.b || out.l ? out : null
}

/** What may be stored: unknown keys, out-of-range numbers and anything that is not a hex colour are dropped. An element with nothing set stores nothing. */
export function validateAdvancedStyle(input: unknown): AdvancedStyle | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined
  const raw = input as Record<string, unknown>, out: AdvancedStyle = {}
  const set = <K extends keyof AdvancedStyle>(key: K, value: AdvancedStyle[K] | null, skip?: AdvancedStyle[K]) => { if (value !== null && value !== undefined && value !== skip) out[key] = value }
  if (typeof raw.linkedStyle === 'string' && LINKED_STYLE_ID.test(raw.linkedStyle)) out.linkedStyle = raw.linkedStyle
  if (out.linkedStyle && Array.isArray(raw.styleOff)) {
    const off = raw.styleOff
    const keys = SHARED_GROUPS.map(group => group[0]).filter(key => off.includes(key))
    if (keys.length) out.styleOff = keys
  }
  set('styleBreakpoints', viewportLimits(raw.styleBreakpoints))
  if (raw.kitBreakpoints === true) out.kitBreakpoints = true
  set('styleRanges', validateStyleRanges(raw.styleRanges))
  set('margin', box(raw.margin, -300, 400)); set('padding', box(raw.padding, 0, 400))
  set('marginM', box(raw.marginM, -300, 400)); set('paddingM', box(raw.paddingM, 0, 400))
  set('marginT', box(raw.marginT, -300, 400)); set('paddingT', box(raw.paddingT, 0, 400)); set('fontSizeT', size(raw.fontSizeT, 8, 200)); set('alignT', pick(raw.alignT, MOBILE_ALIGNS))
  set('fontSize', size(raw.fontSize, 8, 200)); set('fontSizeM', size(raw.fontSizeM, 8, 200))
  set('fontWeight', pick(typeof raw.fontWeight === 'string' ? Number(raw.fontWeight) : raw.fontWeight, FONT_WEIGHTS))
  set('lineHeight', int(raw.lineHeight, 80, 400)); set('letterSpacing', int(raw.letterSpacing, -50, 200), 0)
  set('color', hex(raw.color))
  set('bg', hex(raw.bg))
  if (out.bg) set('bg2', hex(raw.bg2))
  if (out.bg2) {
    set('bgAngle', int(raw.bgAngle, 0, 360) ?? 135)
    set('gradient', readGradient(raw.gradient))
  }
  const width = int(raw.borderWidth, 0, 20)
  if (width) { out.borderWidth = width; out.borderStyle = pick(raw.borderStyle, BORDER_STYLES) ?? 'solid'; out.borderColor = hex(raw.borderColor) ?? '#888888' }
  set('radius', box(raw.radius, 0, 300))
  set('shadow', pick(raw.shadow, SHADOWS)); set('hover', pick(raw.hover, HOVERS)); set('motion', pick(raw.motion, MOTIONS))
  set('loop', pick(raw.loop, LOOPS)); set('surface', pick(raw.surface, SURFACES)); set('textFx', pick(raw.textFx, TEXT_EFFECTS))
  if ((out.textFx === 'gradient' || out.textFx === 'shimmer') && raw.headingFill && typeof raw.headingFill === 'object' && !Array.isArray(raw.headingFill)) {
    const fill = raw.headingFill as Record<string, unknown>
    const bg = hex(fill.bg), bg2 = hex(fill.bg2)
    if (bg && bg2) {
      const gradient = readGradient(fill.gradient)
      out.headingFill = { bg, bg2, bgAngle: int(fill.bgAngle, 0, 360) ?? 135, ...(gradient && { gradient }) }
    }
  }
  const opacity = int(raw.opacity, 0, 100); if (opacity !== null && opacity < 100) out.opacity = opacity
  set('zIndex', int(raw.zIndex, -1, 100), 0); set('minHeight', size(raw.minHeight, 40, 1600)); set('minHeightVh', size(raw.minHeightVh, 10, 100)); set('maxWidth', size(raw.maxWidth, 120, 2400))
  set('widthT', size(raw.widthT, 10, 100)); set('widthM', size(raw.widthM, 10, 100))
  set('minHeightT', size(raw.minHeightT, 1, 1600)); set('minHeightM', size(raw.minHeightM, 1, 1600))
  set('orderT', int(raw.orderT, -12, 12), 0); set('orderM', int(raw.orderM, -12, 12), 0)
  set('gapT', int(raw.gapT, 0, 160)); set('gapM', int(raw.gapM, 0, 160))
  if (raw.hiddenT === true) out.hiddenT = true
  set('widthVisibility', validateWidthVisibility(raw.widthVisibility))
  set('alignM', pick(raw.alignM, MOBILE_ALIGNS))
  set('sticky', pick(raw.sticky, STICKY)); if (out.sticky) set('stickyOffset', int(raw.stickyOffset, 0, 300), 0)
  for (const suffix of ['T', 'M'] as const) {
    const edge = pick(raw[`sticky${suffix}`], DEVICE_STICKY)
    set(`sticky${suffix}`, edge)
    if (edge !== 'off' && (edge || out.sticky)) {
      const gap = `stickyOffset${suffix}` as const
      set(gap, int(raw[gap], 0, 300))
    }
  }
  set('parallax', int(raw.parallax, -60, 60), 0); set('scrollFx', pick(raw.scrollFx, SCROLL_FX))
  // The spotlight draws on ::before, which the beam surface already uses.
  set('pointer', pick(raw.pointer, POINTERS)); if (out.pointer === 'spotlight' && out.surface === 'beam') delete out.pointer
  set('motionPath', readMotionPath(raw.motionPath))
  set('timing', readTiming(raw.timing, out))
  const classes = (Array.isArray(raw.classes) ? raw.classes : typeof raw.classes === 'string' ? raw.classes.split(/\s+/) : []).filter((name): name is string => typeof name === 'string' && /^[a-zA-Z][\w-]{0,40}$/.test(name) && !/^br-/.test(name)).slice(0, 6)
  if (classes.length) out.classes = [...new Set(classes)]
  const custom = cleanCustomCss(raw.customCss); if (custom) out.customCss = custom
  return Object.keys(out).length ? out : undefined
}

const SHADOW_CSS: Record<typeof SHADOWS[number], string> = {
  sm: '0 1px 3px rgb(0 0 0 / .12)', md: '0 8px 24px rgb(0 0 0 / .14)', lg: '0 18px 48px rgb(0 0 0 / .18)', xl: '0 32px 80px rgb(0 0 0 / .24)',
  glow: '0 0 0 1px color-mix(in srgb, var(--primary) 40%, transparent), 0 14px 44px color-mix(in srgb, var(--primary) 35%, transparent)',
}
const HOVER_CSS: Record<typeof HOVERS[number], string> = {
  lift: 'transform: translateY(-6px); box-shadow: 0 18px 44px rgb(0 0 0 / .2)', zoom: 'transform: scale(1.03)',
  glow: 'box-shadow: 0 0 0 1px color-mix(in srgb, var(--primary) 50%, transparent), 0 16px 48px color-mix(in srgb, var(--primary) 40%, transparent)', dim: 'filter: brightness(.88)',
  tilt: 'transform: perspective(900px) rotateX(5deg) rotateY(-5deg) translateY(-4px); box-shadow: 0 26px 54px rgb(0 0 0 / .24)',
  shine: 'transform: translateY(-3px)',
  ring: 'box-shadow: 0 0 0 2px var(--primary), 0 0 0 7px color-mix(in srgb, var(--primary) 22%, transparent)',
  float: 'transform: translateY(-10px); box-shadow: 0 30px 60px -18px rgb(0 0 0 / .32)',
  press: 'transform: scale(.97)',
  colorize: 'filter: grayscale(0)',
}
const ACCENTS = 'var(--primary), #8b5cf6'
/** A layer behind the content, inside the element's own stacking context. */
const behind = (sel: string, body: string) => `${sel}::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; border-radius: inherit; ${body} }`
const sides = (prop: string, b: Box) => `${prop}-block: ${b.t}px ${b.b}px; ${prop}-inline: ${b.r}px ${b.l}px;`
const TEXT = ':is(h1, h2, h3, h4, h5, h6, p, li, blockquote)'
const gapRule = (sel: string, value: number) => `${sel}.br-col, ${sel}.br-section > .br-container > .br-cols { gap:${value}px; }`

const rangeFrame = (sel: string) => `:where(${sel}.br-cell) > .br-widget`

function rangeCss(sel: string, range: StyleRange) {
  const rules: string[] = [], layer: string[] = []
  if (range.width !== undefined) {
    layer.push(`max-inline-size:${range.width}%;`)
    rules.push(`${rangeFrame(sel)} { --br-range-width: none; }`)
  }
  if (range.minHeight !== undefined) layer.push(`min-height:${range.minHeight}px;`)
  if (range.order !== undefined) layer.push(`order:${range.order};`)
  if (range.margin) layer.push(sides('margin', range.margin))
  if (range.padding) {
    layer.push(sides('padding', range.padding))
    rules.push(`${sel}.br-section { --br-range-padding: ${range.padding.t}px ${range.padding.b}px; }`)
    rules.push(`${rangeFrame(sel)} { --br-range-padding: 0px; }`)
  }
  if (range.align) {
    layer.push(`text-align: ${range.align};`)
    rules.push(`${rangeFrame(sel)} { text-align: inherit; }`)
  }
  if (layer.length) rules.push(`${sel} { ${layer.join(' ')} }`)
  if (range.fontSize !== undefined) rules.push(`${sel}, ${sel} ${TEXT} { font-size: ${range.fontSize}px; }`)
  if (range.gap !== undefined) rules.push(gapRule(sel, range.gap))
  return `@media (min-width: ${range.min}px) and (max-width: ${range.max}px) { ${rules.join(' ')} }`
}

/** The id an element's rules hang on. Only ids of the document's own shape are styled. */
export const CUSTOM_CSS_MAX = 8000
/** Element CSS stays inside its own <style>: no tag can close it, and no import, script URL or legacy expression survives. */
export function cleanCustomCss(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value.replace(/</g, '').replace(/@import[^;{]*;?/gi, '').replace(/expression\s*\(/gi, '').replace(/behavior\s*:/gi, '').replace(/(?:java|vb)script\s*:/gi, '').replace(/-moz-binding/gi, '').trim().slice(0, CUSTOM_CSS_MAX)
}
/** `selector` → this element; plain declarations are wrapped in its rule. Braces must balance or nothing is written. */
export function customCssFor(sel: string, css: string | undefined): string {
  const clean = cleanCustomCss(css)
  if (!clean) return ''
  let depth = 0
  for (const c of clean) { if (c === '{') depth++; else if (c === '}' && --depth < 0) return '' }
  if (depth) return ''
  return clean.includes('{') ? clean.replace(/\bselector\b/g, sel) : `${sel} { ${clean} }`
}
/** Marks an element the pointer script follows. */
export function pointerClass(adv: AdvancedStyle | undefined) {
  if (!adv?.pointer) return ''
  const timing = readTiming(adv.timing, adv)
  const off = disabledDevices(timing, 'pointer')
  const classes = ['br-ptr', ...off.map(device => 'br-ptr-off-' + device)]
  if (off.length && timing?.breakpoints) {
    const { mobile, tablet } = timing.breakpoints
    classes.push(`br-ptr-limits-${mobile}-${tablet}`)
  }
  return classes.join(' ')
}
export const styleClass = (id: string) => (/^[a-zA-Z0-9_-]{1,64}$/.test(id) ? `br-x-${id}` : '')

/**
 * The CSS of one element. Spacing and corners use logical properties, so "start" follows the page's direction.
 * Phone values apply under 768px by default. Hover only where there is a pointer that hovers; motion only where the reader
 * has not asked for less of it and the browser can tie an animation to scrolling — elsewhere the element is
 * simply there.
 */
export function advancedCss(id: string, adv: AdvancedStyle | undefined, previewControl = false, clockSource = false): string {
  const name = styleClass(id)
  if (!adv || !name) return ''
  const sel = `.${name}`, base: string[] = [], text: string[] = [], phone: string[] = [], phoneText: string[] = [], tablet: string[] = [], tabletText: string[] = []
  if (adv.margin) base.push(sides('margin', adv.margin))
  if (adv.padding) base.push(sides('padding', adv.padding))
  if (adv.bg) {
    const fill = adv.bg2 ? gradientCss(adv.bg, adv.bg2, adv.bgAngle ?? 135, adv.gradient) : colorValue(adv.bg)
    base.push('background: ' + fill + ';')
  }
  if (adv.borderWidth) base.push(`border: ${adv.borderWidth}px ${adv.borderStyle} ${colorValue(adv.borderColor || '#888888')};`)
  if (adv.color) text.push(`color: ${colorValue(adv.color)};`)
  if (adv.radius) base.push(`border-start-start-radius: ${adv.radius.t}px; border-start-end-radius: ${adv.radius.r}px; border-end-end-radius: ${adv.radius.b}px; border-end-start-radius: ${adv.radius.l}px; overflow: clip;`)
  if (adv.shadow) base.push(`box-shadow: ${SHADOW_CSS[adv.shadow]};`)
  if (adv.opacity !== undefined) base.push(`opacity: ${adv.opacity / 100};`)
  if (adv.zIndex) base.push(`position: relative; z-index: ${adv.zIndex};`)
  if (adv.minHeight) base.push(`min-height: ${adv.minHeight}px;`)
  if (adv.minHeightVh) base.push(`min-height: ${adv.minHeightVh}svh;`)
  if (adv.maxWidth) base.push(`max-width: ${adv.maxWidth}px; margin-inline: auto;`)
  if (adv.fontSize) text.push(`font-size: ${adv.fontSize}px;`)
  if (adv.fontWeight) text.push(`font-weight: ${adv.fontWeight};`)
  if (adv.lineHeight) text.push(`line-height: ${adv.lineHeight / 100};`)
  if (adv.letterSpacing) text.push(`letter-spacing: ${adv.letterSpacing / 10}px;`)
  const limits = viewportLimits(adv.styleBreakpoints)
  const tabletMedia = limits ? `(${limits.mobile}px < width <= ${limits.tablet}px)` : '(min-width: 768px) and (max-width: 1024px)'
  const phoneMedia = limits ? `(width <= ${limits.mobile}px)` : '(max-width: 767px)'
  if (!limits && adv.hiddenT) tablet.push('display:none!important;')
  if (adv.widthT) tablet.push(`max-inline-size:${adv.widthT}%;`)
  if (adv.widthM) phone.push(`max-inline-size:${adv.widthM}%;`)
  if (adv.orderT) tablet.push(`order:${adv.orderT};`)
  if (adv.orderM) phone.push(`order:${adv.orderM};`)
  if (adv.minHeightT) tablet.push(`min-height:${adv.minHeightT}px;`)
  if (adv.minHeightM) phone.push(`min-height:${adv.minHeightM}px;`)
  if (adv.marginT) tablet.push(sides('margin', adv.marginT))
  if (adv.paddingT) tablet.push(sides('padding', adv.paddingT))
  if (adv.alignT) tablet.push(`text-align: ${adv.alignT};`)
  if (adv.fontSizeT) tabletText.push(`font-size: ${adv.fontSizeT}px;`)
  if (adv.marginM) phone.push(sides('margin', adv.marginM))
  if (adv.paddingM) phone.push(sides('padding', adv.paddingM))
  if (adv.alignM) phone.push(`text-align: ${adv.alignM};`)
  if (adv.fontSizeM) phoneText.push(`font-size: ${adv.fontSizeM}px;`)
  const out: string[] = []
  if (base.length) out.push(`${sel} { ${base.join(' ')} }`)
  if (text.length) out.push(`${sel}, ${sel} ${TEXT} { ${text.join(' ')} }`)
  // The shared visibility rules and named timeline guards always use the site tablet range.
  if (limits && adv.hiddenT) out.push(`@media (min-width: 768px) and (max-width: 1024px) { ${sel} { display:none!important; } }`)
  const visibility = widthVisibilityRule(adv.widthVisibility)
  if (visibility) {
    const layer = `${sel}.${visibility.marker}`
    // A hidden section cannot drive a linked view timeline. Override its inline clock only in its own scope.
    const guard = clockSource ? ` .br-clock-scope:has(> .br-section${layer}) { --br-clock-${id}: view() !important; }` : ''
    out.push(`@media ${visibility.media} { ${layer} { display:none!important; }${guard} }`)
  }
  if (tablet.length || tabletText.length) out.push(`@media ${tabletMedia} { ${tablet.length ? `${sel} { ${tablet.join(' ')} } ` : ''}${tabletText.length ? `${sel}, ${sel} ${TEXT} { ${tabletText.join(' ')} }` : ''} }`)
  if (phone.length || phoneText.length) out.push(`@media ${phoneMedia} { ${phone.length ? `${sel} { ${phone.join(' ')} } ` : ''}${phoneText.length ? `${sel}, ${sel} ${TEXT} { ${phoneText.join(' ')} }` : ''} }`)
  if (adv.gapT !== undefined) out.push(`@media ${tabletMedia} { ${gapRule(sel, adv.gapT)} }`)
  if (adv.gapM !== undefined) out.push(`@media ${phoneMedia} { ${gapRule(sel, adv.gapM)} }`)
  const ranges = validateStyleRanges(adv.styleRanges)
  if (ranges) {
    // Reset inherited variables when a template nests another ranged layer.
    const frame = rangeFrame(sel)
    if (ranges.some(range => range.width)) out.push(`${frame} { --br-range-width: initial; }`)
    if (ranges.some(range => range.padding)) out.push(`${sel}.br-section, ${frame} { --br-range-padding: initial; }`)
    if (ranges.some(range => range.align)) out.push(`${frame} { text-align: var(--br-frame-align, start); }`)
    for (const range of ranges) out.push(rangeCss(sel, range))
  }
  const timing = readTiming(adv.timing, adv)
  const motionSel = previewControl ? ':where(:root:not([data-br-reduce])) ' + sel : sel
  if (adv.surface) out.push(surfaceCss(sel, adv.surface, motionSel, timing))
  if (adv.textFx) out.push(textCss(sel, adv.textFx, motionSel, timing, adv.headingFill))
  if (adv.hover) {
    const duration = timing?.hoverDuration === undefined ? '.25s' : timing.hoverDuration + 'ms'
    // Shine draws a light across the element; colorize starts grey. Both only where a pointer hovers, so a phone sees the element as it is.
    const before = adv.hover === 'shine' ? ` ${motionSel} { position: relative; overflow: clip; } ${motionSel}::after { content: ''; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(110deg, transparent 35%, rgb(255 255 255 / .28) 50%, transparent 65%) no-repeat; background-size: 250% 100%; background-position: 130% 0; transition: background-position ${timing?.hoverDuration === undefined ? '.8s' : duration} ease; } ${motionSel}:hover::after { background-position: -30% 0; }` : adv.hover === 'colorize' ? ` ${motionSel} { filter: grayscale(1); }` : ''
    out.push(onMotionDevices(`@media (hover: hover) { ${motionSel} { transition: transform ${duration} ease, box-shadow ${duration} ease, filter ${duration} ease; } ${motionSel}:hover { ${HOVER_CSS[adv.hover]}; }${before} } @media (prefers-reduced-motion: reduce) { ${motionSel}, ${motionSel}:hover { transition: none; transform: none; }${adv.hover === 'shine' ? ` ${motionSel}::after { transition: none; }` : ''} }`, timing, 'hover'))
  }
  const animations = animationCss(motionSel, adv, timing)
  if (animations) out.push(animations)
  if (adv.pointer) {
    // Driven by --mx/--my (0…1) that the builder's pointer script sets; only for a fine pointer and full motion.
    const css = adv.pointer === 'tilt'
      ? `${motionSel} > * { transform: perspective(900px) rotateX(calc((var(--my, .5) - .5) * -10deg)) rotateY(calc((var(--mx, .5) - .5) * 12deg)); transition: transform .2s ease-out; }`
      : adv.pointer === 'magnet'
        ? `${motionSel} > * { translate: calc((var(--mx, .5) - .5) * 16px) calc((var(--my, .5) - .5) * 16px); transition: translate .25s ease-out; }`
        : `${motionSel} { position: relative; } ${motionSel}::before { content: ''; position: absolute; inset: 0; z-index: 1; pointer-events: none; border-radius: inherit; background: radial-gradient(260px circle at calc(var(--mx, .5) * 100%) calc(var(--my, .5) * 100%), color-mix(in srgb, var(--primary) 24%, transparent), transparent 70%); opacity: var(--ptr-on, 0); transition: opacity .3s ease; }`
    out.push(onMotionDevices(`@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) { ${css} }`, timing, 'pointer'))
  }
  // Spotlight and shine also establish positioning. Sticky must win while active.
  if (adv.sticky || adv.stickyT || adv.stickyM) out.push(stickyCss(sel, adv, limits))
  // Last, so the element's own CSS can override everything above.
  const custom = customCssFor(sel, adv.customCss); if (custom) out.push(custom)
  return out.join('\n')
}

// Disjoint ranges let an opt-out keep the normal positioning of the element.
function stickyCss(sel: string, adv: AdvancedStyle, limits?: ViewportLimits) {
  const rule = (edge: AdvancedStyle['stickyT'] = adv.sticky, gap = adv.stickyOffset ?? 0) => {
    if (!edge || edge === 'off') return ''
    const inset = edge === 'top' ? 'inset-block-start' : 'inset-block-end'
    const align = `${sel}.br-col, .br-flow-row > ${sel}.br-cell { align-self: start; }`
    return `${sel} { position: sticky; ${inset}: ${gap}px; z-index: ${adv.zIndex || 5}; } ${align}`
  }
  const desktop = rule(), tablet = rule(adv.stickyT, adv.stickyOffsetT), phone = rule(adv.stickyM, adv.stickyOffsetM)
  if (desktop === tablet && tablet === phone) return desktop
  const wide = limits ? `(width > ${limits.tablet}px)` : '(width >= 1025px)'
  const middle = limits ? `(${limits.mobile}px < width <= ${limits.tablet}px)` : '(767px < width < 1025px)'
  const narrow = limits ? `(width <= ${limits.mobile}px)` : '(width <= 767px)'
  return [
    desktop && `@media ${wide} { ${desktop} }`,
    tablet && `@media ${middle} { ${tablet} }`,
    phone && `@media ${narrow} { ${phone} }`,
  ].filter(Boolean).join('\n')
}

function surfaceCss(sel: string, surface: typeof SURFACES[number], motionSel: string, timing?: MotionTiming): string {
  const stack = `${sel} { position: relative; isolation: isolate; }`
  switch (surface) {
    case 'glass': return `${sel} { background: color-mix(in srgb, var(--card, #ffffff) 58%, transparent); -webkit-backdrop-filter: blur(16px) saturate(1.4); backdrop-filter: blur(16px) saturate(1.4); border: 1px solid color-mix(in srgb, #ffffff 16%, transparent); }`
    case 'mesh': return `${sel} { background-image: radial-gradient(60% 80% at 15% 10%, color-mix(in srgb, var(--primary) 30%, transparent), transparent 70%), radial-gradient(50% 70% at 85% 20%, color-mix(in srgb, #8b5cf6 26%, transparent), transparent 70%), radial-gradient(60% 80% at 60% 100%, color-mix(in srgb, #06b6d4 22%, transparent), transparent 70%); }`
    case 'aurora': return `${stack} ${sel} { overflow: clip; } ${behind(sel, 'inset: -30%; background: radial-gradient(40% 50% at 20% 30%, color-mix(in srgb, var(--primary) 45%, transparent), transparent 70%), radial-gradient(35% 45% at 80% 20%, color-mix(in srgb, #8b5cf6 40%, transparent), transparent 70%), radial-gradient(40% 50% at 60% 90%, color-mix(in srgb, #06b6d4 35%, transparent), transparent 70%); filter: blur(40px);')}` + onMotionDevices(`@media (prefers-reduced-motion: no-preference) { ${motionSel}::before { animation: br-aurora 18s ease-in-out infinite alternate; } }`, timing, 'surface')
    case 'grid': return `${stack} ${behind(sel, 'background-image: linear-gradient(color-mix(in srgb, currentColor 9%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, currentColor 9%, transparent) 1px, transparent 1px); background-size: 44px 44px; -webkit-mask-image: radial-gradient(ellipse at 50% 0%, #000 25%, transparent 75%); mask-image: radial-gradient(ellipse at 50% 0%, #000 25%, transparent 75%);')}`
    case 'dots': return `${stack} ${behind(sel, 'background-image: radial-gradient(color-mix(in srgb, currentColor 18%, transparent) 1.2px, transparent 1.6px); background-size: 22px 22px; -webkit-mask-image: radial-gradient(ellipse at 50% 30%, #000 30%, transparent 78%); mask-image: radial-gradient(ellipse at 50% 30%, #000 30%, transparent 78%);')}`
    case 'beam': return `${stack} ${sel}::before { content: ''; position: absolute; inset: 0; z-index: 1; pointer-events: none; border-radius: inherit; padding: 2px; background: conic-gradient(from var(--br-angle, 0deg), transparent 55%, ${ACCENTS}, transparent 92%); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); mask-composite: exclude; }` + onMotionDevices(`@media (prefers-reduced-motion: no-preference) { ${motionSel}::before { animation: br-beam 4s linear infinite; } }`, timing, 'surface')
  }
}

function textCss(sel: string, effect: typeof TEXT_EFFECTS[number], motionSel: string, timing?: MotionTiming, fill?: AdvancedStyle['headingFill']): string {
  const headings = (selector: string) => `${selector} :is(h1, h2, h3, h4, h5, h6), ${selector}:is(h1, h2, h3, h4, h5, h6)`
  const heads = headings(sel)
  switch (effect) {
    case 'gradient':
    case 'shimmer': {
      const shimmer = effect === 'shimmer'
      const image = fill ? gradientCss(fill.bg, fill.bg2, fill.bgAngle, fill.gradient)
        : shimmer ? 'linear-gradient(110deg, var(--primary) 20%, #ffffff 40%, #8b5cf6 60%, var(--primary) 80%)' : `linear-gradient(120deg, ${ACCENTS})`
      const size = shimmer ? 'background-size: 200% 100%; ' : ''
      const animation = shimmer ? onMotionDevices(`@media (prefers-reduced-motion: no-preference) { ${headings(motionSel)} { animation: br-shimmer 4s linear infinite; } }`, timing, 'textFx') : ''
      return `@media screen and (forced-colors: none) { @supports ((background-clip: text) or (-webkit-background-clip: text)) { ${heads} { background: ${image}; ${size}-webkit-background-clip: text; background-clip: text; color: transparent; } ${animation} } }`
    }
    case 'glow': return `${heads} { text-shadow: 0 0 26px color-mix(in srgb, var(--primary) 55%, transparent), 0 0 2px color-mix(in srgb, var(--primary) 40%, transparent); }`
    // currentColor supplies the stroke. Only make the interior transparent.
    case 'outline': return `@media screen and (forced-colors: none) { @supports (-webkit-text-stroke: 1px currentColor) { ${heads} { -webkit-text-stroke: 1.5px currentColor; -webkit-text-fill-color: transparent; } } }`
  }
}

/** Whether anything is set (the inspector shows a dot on the tab). */
export const hasAdvancedStyle = (adv: AdvancedStyle | undefined) => !!adv && Object.keys(adv).length > 0

/** Device visibility belongs to the destination and is independent of pasted visual choices. */
export function transferableStyle(source: AdvancedStyle, target?: AdvancedStyle) {
  const result = { ...source }
  // The style clipboard is shared across pages. A section link belongs to its document.
  if (source.timing?.timeline === 'linked') {
    result.timing = { ...source.timing, timeline: target?.timing?.timeline, sourceSection: target?.timing?.sourceSection }
  }
  if (target?.hiddenT) result.hiddenT = true
  else delete result.hiddenT
  result.widthVisibility = target?.widthVisibility
  return validateAdvancedStyle(result)
}
