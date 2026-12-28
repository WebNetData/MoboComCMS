import type { AdvancedStyle } from './builder-style'

export const EASINGS = ['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out'] as const
const DEVICES = ['desktop', 'tablet', 'mobile'] as const
type Device = typeof DEVICES[number]
type Interval = [number, number]
export type MotionTiming = {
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
  disabled?: Device[]
}

export const LOOP_MS = { float: 6000, pulse: 2400, breathe: 3000, spin: 14000, wiggle: 3500, gradient: 8000 } satisfies Record<NonNullable<AdvancedStyle['loop']>, number>
const WIDTH: Record<Device, string> = {
  desktop: '(min-width: 1025px)',
  tablet: '(min-width: 768px) and (max-width: 1024.98px)',
  mobile: '(max-width: 767.98px)',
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

/** Keep only overrides for effects present on the same element. */
export function readTiming(input: unknown, style: AdvancedStyle): MotionTiming | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const raw = input as Record<string, unknown>, out: MotionTiming = {}
  const animated = style.motion || style.parallax || style.scrollFx || style.loop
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
  if (animated || style.hover || style.pointer || style.textFx === 'shimmer' || style.surface === 'aurora' || style.surface === 'beam') {
    const devices = Array.isArray(raw.disabled) ? raw.disabled : []
    const disabled = DEVICES.filter(device => devices.includes(device))
    if (disabled.length) out.disabled = disabled
  }
  for (const key of Object.keys(out) as (keyof MotionTiming)[]) if (out[key] === undefined) delete out[key]
  return Object.keys(out).length ? out : undefined
}

export function onMotionDevices(css: string, timing: MotionTiming | undefined) {
  if (!timing?.disabled?.length) return css
  const widths = DEVICES.filter(d => !timing.disabled?.includes(d)).map(d => WIDTH[d])
  return widths.length ? `@media ${widths.join(', ')} { ${css} }` : ''
}

function range(phase: 'entry' | 'exit' | 'cover', bounds: Interval = [0, 100]) {
  return `${phase} ${bounds[0]}% ${phase} ${bounds[1]}%`
}

function loopAnimation(effect: NonNullable<AdvancedStyle['loop']>, timing: MotionTiming) {
  const ms = timing.loopDuration ?? LOOP_MS[effect]
  const easing = timing.easing ?? (effect === 'spin' ? 'linear' : effect === 'gradient' ? 'ease' : 'ease-in-out')
  return `br-loop-${effect} ${ms / 1000}s ${easing} ${timing.iterations ?? 'infinite'}`
}

/** One ordered animation list. Browsers without view timelines keep the time-based tracks. */
export function animationCss(sel: string, adv: AdvancedStyle, timing: MotionTiming = {}) {
  const animations: { name: string; range?: string }[] = []
  const ease = timing.easing || 'linear'
  if (adv.motion) {
    animations.push(timing.trigger === 'load'
      ? { name: `br-in-${adv.motion} ${timing.duration ?? 600}ms ${timing.easing ?? 'ease-out'} ${timing.delay ?? 0}ms backwards` }
      : { name: `br-in-${adv.motion} ${ease} both`, range: range('entry', timing.entry ?? [0, 45]) })
  }
  if (adv.parallax) animations.push({ name: `br-parallax${timing.axis === 'x' ? '-x' : ''} ${ease} both`, range: range('cover', timing.depth) })
  if (adv.scrollFx) animations.push({ name: `br-out-${adv.scrollFx} ${ease} forwards`, range: range('exit', timing.exit) })
  if (adv.loop) animations.push({ name: loopAnimation(adv.loop, timing) })
  if (!animations.length) return ''
  const parts: string[] = []
  const timed = animations.filter(a => !a.range)
  if (timed.length) parts.push(`${sel} { animation: ${timed.map(a => a.name).join(', ')};${adv.loop === 'gradient' ? ' background-size: 240% 240%;' : ''} }`)
  // A focused control must be visible even during a delayed entrance. Advance
  // only the time-based entrance, leaving sibling tracks on their own clocks.
  if (adv.motion && timing.trigger === 'load') {
    parts.push(`${sel}:focus-within { animation-delay: ${animations.map((_, i) => i ? '0s' : '-3s').join(', ')}; }`)
  }
  if (timed.length !== animations.length) {
    const names = animations.map(a => a.name).join(', ')
    const timelines = animations.map(a => a.range ? 'view()' : 'auto').join(', ')
    const ranges = animations.map(a => a.range ?? 'normal').join(', ')
    const depth = adv.parallax ? ` --br-plx: ${adv.parallax}px;` : ''
    const overlap = (adv.parallax && adv.loop === 'float') || (adv.scrollFx === 'shrink' && adv.loop === 'pulse') ||
      (adv.scrollFx === 'rotate' && (adv.loop === 'spin' || adv.loop === 'wiggle'))
    const composition = overlap ? ` animation-composition: ${animations.map((_, i) => i === animations.length - 1 ? 'add' : 'replace').join(', ')};` : ''
    const focus = adv.motion && timing.trigger !== 'load'
      ? ` ${sel}:focus-within { animation-name: ${animations.map((track, i) => i ? track.name.split(' ')[0] : 'none').join(', ')}; }` : ''
    parts.push(`@supports (animation-timeline: view()) { ${sel} {${depth} animation: ${names}; animation-timeline: ${timelines}; animation-range: ${ranges};${composition} }${focus} }`)
  }
  return onMotionDevices(`@media (prefers-reduced-motion: no-preference) { ${parts.join(' ')} }`, timing)
}
