import { maskFields, type VisualMask } from './builder-mask'
import { KIT_REF } from './builder-color'
import { readGradient, type Gradient } from './builder-gradient'

export const MAX_BACKGROUNDS = 4
export const BLEND_MODES = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'soft-light', 'hard-light', 'difference', 'color', 'luminosity'] as const
export const BACKGROUND_DEVICES = ['all', 'wide', 'phone', 'hidden'] as const
type LayerBase = {
  mask?: VisualMask
  id: string
  blend: typeof BLEND_MODES[number]
  device: typeof BACKGROUND_DEVICES[number]
  opacity: number
  hover?: number
}
export type PictureLayer = LayerBase & {
  kind: 'image'
  src: string
  fit: 'cover' | 'contain'
  pattern?: { repeat: 'repeat' | 'repeat-x' | 'repeat-y'; width: number; phoneWidth?: number }
  x: number
  y: number
  phone?: { x: number; y: number; src?: string }
}
export type VideoLayer = LayerBase & {
  kind: 'video'
  src: string
  poster: string
  fit: 'cover' | 'contain'
  x: number
  y: number
  autoplay: boolean
  loop: boolean
  start?: number
  end?: number
  stillOnPhone?: boolean
}
export const MAX_BACKGROUND_SLIDES = 12
export type BackgroundSlide = { id: string; src: string; x: number; y: number }
export type SlideshowLayer = LayerBase & {
  kind: 'slideshow'
  slides: BackgroundSlide[]
  seconds: number
  transition: 'fade' | 'cut' | 'slide' | 'left' | 'right' | 'up' | 'down'
  fit?: 'contain' | 'none' | 'scale-down'
  duration: number
  zoom: 'none' | 'in' | 'out'
  autoplay: boolean
  loop: boolean
  shuffle: boolean
}
export type BackgroundLayer = PictureLayer
  | SlideshowLayer
  | VideoLayer
  | LayerBase & { kind: 'solid'; bg: string }
  | LayerBase & { kind: 'gradient'; bg: string; bg2: string; bgAngle: number; gradient?: Gradient }

function bounded(value: unknown, max = 100): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > max) throw new Error('Invalid background value')
  return value
}

function tileWidth(input: unknown) {
  const width = bounded(input, 1024)
  if (width < 8) throw new Error('Invalid tile size')
  return width
}

function patternFields(input: unknown): Pick<PictureLayer, 'pattern'> {
  if (input === undefined) return {}
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid background pattern')
  const { repeat, width, phoneWidth } = input as Record<string, unknown>
  if (repeat !== 'repeat' && repeat !== 'repeat-x' && repeat !== 'repeat-y') throw new Error('Invalid tile repeat')
  return { pattern: { repeat, width: tileWidth(width), ...(phoneWidth !== undefined && { phoneWidth: tileWidth(phoneWidth) }) } }
}

function colour(value: unknown) {
  if (typeof value !== 'string' || (!KIT_REF.test(value) && !/^#[a-f0-9]{6}(?:[a-f0-9]{2})?$/i.test(value))) throw new Error('Invalid background colour')
  return value.toLowerCase()
}

export function layerImage(src: unknown, safeSrc: (src: string) => string) {
  if (typeof src !== 'string' || !src || src.length > 2048 || src !== safeSrc(src) || /[\u0000-\u001f\u007f]/.test(src)) return ''
  if (src.startsWith('/')) return src
  try {
    const url = new URL(src)
    return url.protocol === 'https:' && !url.username && !url.password ? src : ''
  } catch { return '' }
}

/** Decorative videos use direct assets. Never turn a player page, a transfer
 * redirect or an arbitrary relative endpoint into an automatic media load. */
export function layerVideo(src: unknown, safeSrc: (src: string) => string) {
  const value = layerImage(src, safeSrc)
  if (!value || value.includes('#') || /%(?:2f|5c|00)/i.test(value.split('?')[0])) return ''
  try {
    const { pathname } = new URL(value, 'https://site.invalid')
    if (!/\.(?:mp4|webm)$/i.test(pathname) || /^\/(?:api|admin)(?:\/|$)/i.test(pathname)) return ''
    if (value.startsWith('/') && !/^\/(?:files|images|media|uploads|videos)\//.test(pathname)) return ''
    return value
  } catch { return '' }
}

function readShow(input: SlideshowLayer, safeSrc: (src: string) => string) {
  const { slides, seconds, duration, transition, zoom, autoplay, loop, shuffle } = input
  if (!Array.isArray(slides) || slides.length > MAX_BACKGROUND_SLIDES) throw new Error('Invalid slide count')
  if (typeof seconds !== 'number' || seconds < 2 || seconds > 60 || !Number.isInteger(seconds * 20) ||
    bounded(duration, 1900) % 50 !== 0) throw new Error('Invalid slide timing')
  if (input.fit !== undefined && !['contain', 'none', 'scale-down'].includes(input.fit)) throw new Error('Invalid photo size')
  if (!['cut', 'fade', 'slide', 'left', 'right', 'up', 'down'].includes(transition) || !['none', 'in', 'out'].includes(zoom) ||
    [autoplay, loop, shuffle].some(value => typeof value !== 'boolean')) throw new Error('Invalid slide options')
  const ids = new Set<string>()
  return { seconds, duration, transition, zoom, autoplay, loop, shuffle, ...(input.fit && { fit: input.fit }), slides: slides.map(slide => {
    if (!slide || typeof slide !== 'object' || Array.isArray(slide)) throw new Error('Invalid slide')
    const { id, src, x, y } = slide
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id) || ids.has(id)) throw new Error('Invalid slide ID')
    ids.add(id)
    if (src !== '' && !layerImage(src, safeSrc)) throw new Error('Invalid slide image')
    return { id, src, x: bounded(x), y: bounded(y) }
  }) }
}

/** A malformed saved decoration must not erase its host section. Reject a bad
 * submission before it can overwrite the last good stack. */
export function backgroundFields(input: unknown, safeSrc: (src: string) => string, source: 'storage' | 'submission'): { layers?: BackgroundLayer[] } {
  if (source === 'submission') return readStack(input, safeSrc, source)
  try { return readStack(input, safeSrc, source) } catch { return {} }
}

/** Layers are ordered front to back. IDs are unique inside one section. */
function readStack(input: unknown, safeSrc: (src: string) => string, source: 'storage' | 'submission'): { layers?: BackgroundLayer[] } {
  if (input === undefined) return {}
  if (!Array.isArray(input) || input.length > MAX_BACKGROUNDS) throw new Error('Invalid background stack')
  if (!input.length) return {}
  const ids = new Set<string>()
  let hasVideo = false
  let hasShow = false
  const layers = input.map((raw): BackgroundLayer => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid background layer')
    const { id, kind, blend, device, opacity, hover } = raw
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id) || ids.has(id)) throw new Error('Invalid background ID')
    ids.add(id)
    if (!BLEND_MODES.includes(blend) || !BACKGROUND_DEVICES.includes(device)) throw new Error('Invalid background mode')
    const base = { ...maskFields(raw.mask, source), id, blend, device, opacity: bounded(opacity), ...(hover !== undefined ? { hover: bounded(hover) } : {}) }
    if (kind === 'solid') return { ...base, kind, bg: colour(raw.bg) }
    if (kind === 'gradient') {
      const gradient = readGradient(raw.gradient)
      if (raw.gradient !== undefined && !gradient && !(raw.gradient?.kind === 'linear' &&
        raw.gradient.x === 50 && raw.gradient.y === 50 && Array.isArray(raw.gradient.stops) && !raw.gradient.stops.length)) {
        throw new Error('Invalid gradient')
      }
      return { ...base, kind, bg: colour(raw.bg), bg2: colour(raw.bg2), bgAngle: bounded(raw.bgAngle, 360),
        ...(gradient && { gradient }) }
    }
    if (kind === 'slideshow') {
      if (hasShow) throw new Error('Only one background slideshow per section')
      hasShow = true
      return { ...base, kind, ...readShow(raw, safeSrc) }
    }
    if (kind === 'video') {
      if (hasVideo) throw new Error('Only one background video per section')
      hasVideo = true
      const { src, poster, fit, autoplay, loop } = raw
      if ((src !== '' && !layerVideo(src, safeSrc)) || (poster !== '' && !layerImage(poster, safeSrc))) throw new Error('Invalid video asset')
      if ((fit !== 'cover' && fit !== 'contain') || typeof autoplay !== 'boolean' || typeof loop !== 'boolean') throw new Error('Invalid video options')
      const start = raw.start !== undefined ? bounded(raw.start, 86399) : 0
      const end = raw.end !== undefined ? bounded(raw.end, 86400) : undefined
      if (end !== undefined && end <= start) throw new Error('Invalid background clip range')
      if (raw.stillOnPhone !== undefined && typeof raw.stillOnPhone !== 'boolean') throw new Error('Invalid phone video choice')
      return { ...base, kind, src, poster, fit, autoplay, loop, x: bounded(raw.x), y: bounded(raw.y),
        ...(start > 0 && { start }), ...(end !== undefined && { end }), ...(raw.stillOnPhone && { stillOnPhone: true }) }
    }
    if (kind !== 'image' || (raw.fit !== 'cover' && raw.fit !== 'contain')) throw new Error('Invalid background type')
    const { src, fit, phone } = raw
    if (src !== '' && !layerImage(src, safeSrc)) throw new Error('Invalid background image')
    if (phone?.src !== undefined && !layerImage(phone.src, safeSrc)) throw new Error('Invalid phone background image')
    return { ...base, kind, src, fit, x: bounded(raw.x), y: bounded(raw.y), ...patternFields(raw.pattern),
      ...(phone !== undefined ? { phone: { x: bounded(phone?.x), y: bounded(phone?.y), ...(phone?.src && { src: phone.src }) } } : {}) }
  })
  return { layers }
}
