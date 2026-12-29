import { colorValue, KIT_REF } from './builder-color'

export type Gradient = {
  kind: 'linear' | 'radial' | 'conic'
  x: number
  y: number
  stops: { color: string; at: number }[]
}

const percent = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100

/** Both endpoints remain in bg and bg2, including on legacy two-colour documents. */
export function readGradient(input: unknown): Gradient | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const { kind, x, y, stops } = input as Record<string, unknown>
  if (kind !== 'linear' && kind !== 'radial' && kind !== 'conic') return
  if (!percent(x) || !percent(y) || !Array.isArray(stops) || stops.length > 4) return
  // Returning to the original two colours should also restore shared style inheritance.
  if (kind === 'linear' && x === 50 && y === 50 && !stops.length) return
  const gradient: Gradient = { kind, x, y, stops: [] }
  let previous = 0
  for (const point of stops) {
    if (!point || typeof point !== 'object' || Array.isArray(point)) return
    const { at, color } = point
    if (!percent(at) || at <= previous || at >= 100) return
    if (typeof color !== 'string' || (!KIT_REF.test(color) && !/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(color))) return
    gradient.stops.push({ at, color: color.toLowerCase() })
    previous = at
  }
  return gradient
}

/** Called with validated appearance values. Keep the original two-stop CSS byte for byte. */
export function gradientCss(bg: string, bg2: string, angle: number, gradient?: Gradient) {
  const colours = [colorValue(bg), ...(gradient?.stops ?? []).map(stop => colorValue(stop.color) + ' ' + stop.at + '%'), colorValue(bg2)].join(', ')
  if (gradient && gradient.kind !== 'linear') {
    const center = 'at ' + gradient.x + '% ' + gradient.y + '%'
    return gradient.kind === 'radial'
      ? 'radial-gradient(circle ' + center + ', ' + colours + ')'
      : 'conic-gradient(from ' + angle + 'deg ' + center + ', ' + colours + ')'
  }
  return 'linear-gradient(' + angle + 'deg, ' + colours + ')'
}
