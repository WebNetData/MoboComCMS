import { isScrollSource, scrollSourceId } from './builder-scroll-source'
import { pathFrames, readMotionPath } from './builder-motion-path'
import { GRID_BREAKPOINT_DEFAULTS, viewportLimits, type ViewportLimits } from './grid-breakpoints'
import type { AdvancedStyle } from './builder-style'

export const EASINGS = ['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out'] as const
export const DEVICES = ['desktop', 'tablet', 'mobile'] as const
type Device = typeof DEVICES[number]
const TRACKS = ['motion', 'motionPath', 'parallax', 'scrollFx', 'loop'] as const
const EFFECTS = [...TRACKS, 'hover', 'pointer', 'surface', 'textFx'] as const
export type MotionEffect = typeof EFFECTS[number]
type Interval = [number, number]
export const DEVICE_TIMES = {
  duration: { effect: 'motion', min: 100, max: 3000 },
  delay: { effect: 'motion', min: 0, max: 3000 },
  loopDuration: { effect: 'loop', min: 500, max: 30000 },
  hoverDuration: { effect: 'hover', min: 0, max: 1200 },
} as const
export type TimeField = keyof typeof DEVICE_TIMES
type DeviceTimes = Partial<Record<TimeField, number>>
export type MotionTiming = {
  timeline?: 'section' | 'linked'
  sourceSection?: string
  trigger?: 'load' | 'view'
  duration?: number
  delay?: number
  easing?: typeof EASINGS[number]
  entry?: Interval
  exit?: Interval
  depth?: Interval
  axis?: 'x' | 'y'
  loopDuration?: number
  iterations?: number
  hoverDuration?: number
  breakpoints?: ViewportLimits
  disabled?: Device[]
  disabledByEffect?: Partial<Record<MotionEffect, Device[]>>
  byDevice?: Partial<Record<Device, DeviceTimes>>
}

export const LOOP_MS = { float: 6000, pulse: 2400, breathe: 3000, spin: 14000, wiggle: 3500, gradient: 8000 } satisfies Record<NonNullable<AdvancedStyle['loop']>, number>
// Inclusive device limits become contiguous half-open ranges, including fractional widths.
export function motionWidths(limits?: ViewportLimits): Record<Device, string> {
  const { mobile, tablet } = viewportLimits(limits) ?? GRID_BREAKPOINT_DEFAULTS
  return {
    desktop: `(min-width: ${tablet + 1}px)`,
    tablet: `(${mobile + 1}px <= width < ${tablet + 1}px)`,
    mobile: `(width < ${mobile + 1}px)`,
  }
}

function bounded(value: unknown, min: number, max: number, fallback?: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return
  const n = Math.max(min, Math.min(max, Math.round(value)))
  return n === fallback ? undefined : n
}

function interval(input: unknown, end = 100): Interval | undefined {
  if (!Array.isArray(input) || input.length !== 2) return
  const start = bounded(input[0], 0, 100), stop = bounded(input[1], 0, 100)
  if (start === undefined || stop === undefined || start >= stop || (start === 0 && stop === end)) return
  return [start, stop]
}

/** Only animated paint participates. Static gradients and text stay visible. */
export function motionEffects(style: AdvancedStyle) {
  return EFFECTS.filter(effect => {
    if (effect === 'surface') return style.surface === 'aurora' || style.surface === 'beam'
    if (effect === 'textFx') return style.textFx === 'shimmer'
    return !!style[effect]
  })
}

function devices(input: unknown) {
  return Array.isArray(input) ? DEVICES.filter(device => input.includes(device)) : []
}

export function timeFields(style: AdvancedStyle, timing: MotionTiming) {
  return (Object.keys(DEVICE_TIMES) as TimeField[]).filter(field => {
    const { effect } = DEVICE_TIMES[field]
    return !!style[effect] && (effect !== 'motion' || timing.trigger === 'load')
  })
}

function readDeviceTimes(input: unknown, style: AdvancedStyle, out: MotionTiming) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const keys = timeFields(style, out)
  for (const device of DEVICES) {
    const values = (input as Record<string, unknown>)[device]
    if (!values || typeof values !== 'object' || Array.isArray(values)) continue
    const times: DeviceTimes = {}
    for (const key of keys) {
      const { min, max } = DEVICE_TIMES[key]
      const value = bounded((values as Record<string, unknown>)[key], min, max)
      // Explicit zero and values equal to the base must survive later base edits.
      if (value !== undefined) times[key] = value
    }
    if (Object.keys(times).length) {
      out.byDevice ??= {}
      out.byDevice[device] = times
    }
  }
}

function readTargets(raw: Record<string, unknown>, style: AdvancedStyle, out: MotionTiming) {
  const effects = motionEffects(style)
  if (!effects.length) return
  readDeviceTimes(raw.byDevice, style, out)
  const limits = viewportLimits(raw.breakpoints)
  if (limits) out.breakpoints = limits
  const disabled = devices(raw.disabled)
  if (disabled.length) out.disabled = disabled
  const overrides = raw.disabledByEffect
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) return
  // Global suppression is reversible. Keep independent choices under a disabled column.
  for (const effect of effects) {
    if (!Object.hasOwn(overrides, effect)) continue
    const off = devices((overrides as Record<string, unknown>)[effect])
    if (off.length) {
      out.disabledByEffect ??= {}
      out.disabledByEffect[effect] = off
    }
  }
}

export function hasScrollMotion(style: AdvancedStyle, trigger?: unknown) {
  return !!(style.parallax || style.scrollFx || style.motionPath?.trigger === 'view' || (style.motion && trigger !== 'load'))
}

/** Keep only overrides for effects present on the same element. */
export function readTiming(input: unknown, style: AdvancedStyle): MotionTiming | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const raw = input as Record<string, unknown>, out: MotionTiming = {}
  if (raw.timeline === 'section' && hasScrollMotion(style, raw.trigger)) out.timeline = 'section'
  if (raw.timeline === 'linked' && isScrollSource(raw.sourceSection) && hasScrollMotion(style, raw.trigger)) {
    out.timeline = 'linked'
    out.sourceSection = raw.sourceSection
  }
  const animated = style.motionPath || style.motion || style.parallax || style.scrollFx || style.loop
  if (animated && EASINGS.some(e => e === raw.easing)) out.easing = raw.easing as MotionTiming['easing']
  if (style.motion && raw.trigger === 'load') {
    out.trigger = 'load'
    out.duration = bounded(raw.duration, 100, 3000, 600)
    out.delay = bounded(raw.delay, 0, 3000, 0)
  } else if (style.motion) out.entry = interval(raw.entry, 45)
  if (style.scrollFx) out.exit = interval(raw.exit)
  if (style.parallax) {
    if (raw.axis === 'x') out.axis = 'x'
    out.depth = interval(raw.depth)
  }
  if (style.loop) {
    out.loopDuration = bounded(raw.loopDuration, 500, 30000, LOOP_MS[style.loop])
    out.iterations = bounded(raw.iterations, 1, 20)
  }
  if (style.hover) out.hoverDuration = bounded(raw.hoverDuration, 0, 1200, 250)
  readTargets(raw, style, out)
  for (const key of Object.keys(out) as (keyof MotionTiming)[]) if (out[key] === undefined) delete out[key]
  return Object.keys(out).length ? out : undefined
}

export function motionDisabled(timing: MotionTiming | undefined, effect: MotionEffect, device: Device) {
  return !!(timing?.disabled?.includes(device) || timing?.disabledByEffect?.[effect]?.includes(device))
}

export function disabledDevices(timing: MotionTiming | undefined, effect: MotionEffect) {
  return DEVICES.filter(device => motionDisabled(timing, effect, device))
}

function atWidths(css: string, enabled: Device[], timing?: MotionTiming) {
  if (!css || !enabled.length) return ''
  if (enabled.length === DEVICES.length) return css
  const queries = motionWidths(timing?.breakpoints)
  return `@media ${enabled.map(d => queries[d]).join(', ')} { ${css} }`
}

export function onMotionDevices(css: string, timing: MotionTiming | undefined, effect: MotionEffect) {
  const off = disabledDevices(timing, effect)
  return off.length ? atWidths(css, DEVICES.filter(device => !off.includes(device)), timing) : css
}

// Share identical variants. Device filters are applied before any CSS is emitted.
function groupedCss(enabled: Device[], timing: MotionTiming, render: (device: Device) => string) {
  const groups = new Map<string, Device[]>()
  for (const device of enabled) {
    const css = render(device)
    if (css) groups.set(css, [...(groups.get(css) ?? []), device])
  }
  return [...groups].map(([css, devices]) => atWidths(css, devices, timing)).join('')
}

export function hoverTimingCss(timing: MotionTiming = {}, render: (ms?: number) => string) {
  return groupedCss(DEVICES.filter(device => !motionDisabled(timing, 'hover', device)), timing,
    device => render(timing.byDevice?.[device]?.hoverDuration ?? timing.hoverDuration))
}

function range(phase: 'entry' | 'exit' | 'cover', bounds: Interval = [0, 100]) {
  return `${phase} ${bounds[0]}% ${phase} ${bounds[1]}%`
}

function loopAnimation(effect: NonNullable<AdvancedStyle['loop']>, timing: MotionTiming) {
  const ms = timing.loopDuration ?? LOOP_MS[effect]
  const easing = timing.easing ?? (effect === 'spin' ? 'linear' : effect === 'gradient' ? 'ease' : 'ease-in-out')
  return `br-loop-${effect} ${ms / 1000}s ${easing} ${timing.iterations ?? 'infinite'}`
}

type Track = {
  name: string
  range?: string
  focus?: 'finish' | 'skip'
  add?: boolean
}

function trackRules(sel: string, tracks: Track[], adv: AdvancedStyle) {
  if (!tracks.length) return ''
  const view = tracks.some(item => item.range)
  const names = tracks.map(item => item.name).join(', ')
  let css = `animation: ${names};`
  if (adv.loop === 'gradient') css += ' background-size: 240% 240%;'
  if (view) {
    if (adv.parallax) css += ` --br-plx: ${adv.parallax}px;`
    const source = scrollSourceId(adv)
    const timeline = source ? `var(--br-clock-${source}, view())`
      : adv.timing?.timeline === 'section' ? 'var(--br-section-clock, view())' : 'view()'
    css += ` animation-timeline: ${tracks.map(item => item.range ? timeline : 'auto').join(', ')};`
    css += ` animation-range: ${tracks.map(item => item.range ?? 'normal').join(', ')};`
  }
  if (tracks.some(item => item.add)) {
    css += ` animation-composition: ${tracks.map(item => item.add ? 'add' : 'replace').join(', ')};`
  }
  let focus = ''
  if (tracks.some(item => item.focus === 'finish')) {
    focus += ` animation-delay: ${tracks.map(item => item.focus === 'finish' ? '-3s' : '0s').join(', ')};`
  }
  if (tracks.some(item => item.focus === 'skip')) {
    focus += ` animation-name: ${tracks.map(item => item.focus === 'skip' ? 'none' : item.name.split(' ')[0]).join(', ')};`
  }
  return `${sel} { ${css} }` + (focus ? ` ${sel}:focus-within {${focus} }` : '')
}

/** Each fallback receives matching lists of names, delays, timelines and composition modes. */
function trackSet(sel: string, tracks: Track[], adv: AdvancedStyle) {
  const timed = tracks.filter(item => !item.range)
  let css = trackRules(sel, timed, adv)
  if (timed.length !== tracks.length) {
    if (css) css += ' '
    css += `@supports (animation-timeline: view()) { ${trackRules(sel, tracks, adv)} }`
  }
  return css
}

function animationsFor(sel: string, adv: AdvancedStyle, timing: MotionTiming, pathName?: string) {
  const tracks: Track[] = []
  const ease = timing.easing || 'linear'
  if (adv.motion) {
    tracks.push(timing.trigger === 'load'
      ? { name: `br-in-${adv.motion} ${timing.duration ?? 600}ms ${timing.easing ?? 'ease-out'} ${timing.delay ?? 0}ms backwards`, focus: 'finish' }
      : { name: `br-in-${adv.motion} ${ease} both`, range: range('entry', timing.entry ?? [0, 45]), focus: 'skip' })
  }
  if (adv.parallax) tracks.push({ name: `br-parallax${timing.axis === 'x' ? '-x' : ''} ${ease} both`, range: range('cover', timing.depth) })
  if (adv.scrollFx) tracks.push({ name: `br-out-${adv.scrollFx} ${ease} forwards`, range: range('exit', timing.exit) })
  if (adv.loop) {
    const overlap = !!adv.parallax && adv.loop === 'float' || adv.scrollFx === 'shrink' && adv.loop === 'pulse' ||
      adv.scrollFx === 'rotate' && (adv.loop === 'spin' || adv.loop === 'wiggle')
    tracks.push({ name: loopAnimation(adv.loop, timing), add: overlap })
  }
  const path = adv.motionPath
  if (path && pathName) {
    const overlap = !!adv.parallax || adv.loop === 'float'
    const track: Track = path.trigger === 'load'
      ? { name: `${pathName} ${path.duration}ms linear ${path.delay}ms backwards`, focus: 'finish', add: overlap }
      : { name: `${pathName} linear both`, range: range('cover', path.range), focus: 'skip', add: overlap }
    const combined = trackSet(sel, [...tracks, track], adv)
    // Older engines must not let a path replace an existing translation.
    return overlap
      ? trackSet(sel, tracks, adv) + ` @supports (animation-composition: add) { ${combined} }`
      : combined
  }
  return trackSet(sel, tracks, adv)
}

/** Rebuild the parallel CSS lists for each distinct set of enabled tracks.
 * Share both matching device variants and the sampled path keyframes. */
export function animationCss(sel: string, adv: AdvancedStyle, timing: MotionTiming = {}) {
  if (!TRACKS.some(effect => adv[effect])) return ''
  const enabled = DEVICES.filter(device => !timing.disabled?.includes(device))
  if (!enabled.length) return ''
  const path = readMotionPath(adv.motionPath)
  const frames = path && enabled.some(device => !timing.disabledByEffect?.motionPath?.includes(device))
    ? pathFrames(path, timing.easing ?? (path.trigger === 'load' ? 'ease-out' : 'linear')) : undefined
  const source = adv.motionPath ? { ...adv, motionPath: path } : adv
  if (!timing.disabledByEffect && !timing.byDevice) {
    const css = animationsFor(sel, source, timing, frames?.name)
    return css ? atWidths(`@media (prefers-reduced-motion: no-preference) { ${frames?.css ?? ''}${css} }`, enabled, timing) : ''
  }
  const css = groupedCss(enabled, timing, device => {
    const style = { ...source }
    for (const effect of TRACKS) {
      if (timing.disabledByEffect?.[effect]?.includes(device)) delete style[effect]
    }
    return animationsFor(sel, style, { ...timing, ...timing.byDevice?.[device] }, frames?.name)
  })
  return css ? `@media (prefers-reduced-motion: no-preference) { ${frames?.css ?? ''}${css} }` : ''
}
