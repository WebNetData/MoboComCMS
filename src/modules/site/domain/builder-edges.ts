import { KIT_REF } from './builder-color'

/** Section decorations stay in the document as bounded choices, never user SVG. */
export const EDGE_PATHS = {
  wave: 'M0 0 H1200 V42 C940 142 830 -22 595 56 S185 106 0 42 Z',
  swell: 'M0 0 H1200 V72 C760 180 440 -86 0 80 Z',
  arch: 'M0 0 H1200 V100 Q600 -85 0 100 Z',
  tilt: 'M0 0 H1200 V100 Z',
  peak: 'M0 0 H1200 V12 L790 95 L470 36 L220 76 L0 10 Z',
  steps: 'M0 0 H1200 V100 H960 V74 H720 V54 H480 V38 H240 V18 H0 Z',
} as const
export type EdgeShape = keyof typeof EDGE_PATHS
export type SectionEdge = {
  shape: EdgeShape; color: string; height: number; mobile: number; flip: boolean
  /** Independent percentages of the section, with 100% implicit on both devices. */
  width?: number; mobileWidth?: number
}
export type SectionEdges = Partial<Record<'top' | 'bottom', SectionEdge>>

function height(value: unknown) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 240
}

function expandedWidth(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 100 && value <= 300
}

function readEdge(input: unknown): SectionEdge | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const { shape, color, height: desktop, mobile, flip, width, mobileWidth } = input as SectionEdge
  if (typeof shape !== 'string' || !Object.hasOwn(EDGE_PATHS, shape)) return
  if (typeof color !== 'string' || (!/^#[a-f0-9]{6}(?:[a-f0-9]{2})?$/i.test(color) && !KIT_REF.test(color))) return
  if (!height(desktop) || !height(mobile) || typeof flip !== 'boolean') return
  return {
    shape, color: color.toLowerCase(), height: desktop, mobile, flip,
    ...(expandedWidth(width) && { width }),
    ...(expandedWidth(mobileWidth) && { mobileWidth }),
  }
}

export function edgeFields(input: unknown): { edges?: SectionEdges } {
  if (input == null) return {}
  const raw = input as Record<string, unknown>
  const top = readEdge(raw.top), bottom = readEdge(raw.bottom)
  return top || bottom ? { edges: { ...(top && { top }), ...(bottom && { bottom }) } } : {}
}
