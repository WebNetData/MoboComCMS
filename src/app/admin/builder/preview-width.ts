import { GRID_BREAKPOINT_DEFAULTS } from '@/modules/site/domain/grid-breakpoints'

export const PREVIEW_MIN_WIDTH = 240
export const PREVIEW_MAX_WIDTH = 2560
export const PREVIEW_WIDTH = { desktop: 1440, tablet: 820, mobile: 390 } as const

export function readWidth(raw: string) {
  const digits = '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'
  const normalized = raw.trim().replace(/[۰-۹٠-٩]/g, digit => String(digits.indexOf(digit) % 10))
  return /^\d+$/.test(normalized) ? Number(normalized) : NaN
}

/** Classify default grid controls without changing any layer's custom ranges. */
export function previewDevice(width: number): keyof typeof PREVIEW_WIDTH {
  if (width <= GRID_BREAKPOINT_DEFAULTS.mobile) return 'mobile'
  return width <= GRID_BREAKPOINT_DEFAULTS.tablet ? 'tablet' : 'desktop'
}
