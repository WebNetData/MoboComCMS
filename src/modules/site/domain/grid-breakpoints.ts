export type GridBreakpoints = { basis: 'viewport' | 'container'; mobile: number; tablet: number }
export const GRID_BREAKPOINT_DEFAULTS: GridBreakpoints = { basis: 'viewport', mobile: 767, tablet: 1024 }

export const GRID_BREAKPOINT_LIMITS = {
  mobile: { min: 240, max: 1200 }, tablet: { min: 320, max: 1920 },
} as const

export type ViewportLimits = Pick<GridBreakpoints, 'mobile' | 'tablet'>

export function viewportLimits(input: unknown): ViewportLimits | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const { mobile, tablet } = input as Partial<ViewportLimits>
  const valid = gridBreakpoints({ basis: 'viewport', mobile, tablet })
  if (valid) return { mobile: valid.mobile, tablet: valid.tablet }
}

export function gridBreakpoints(raw: unknown): GridBreakpoints | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return
  const { basis, mobile, tablet } = raw as Partial<GridBreakpoints>
  if (basis !== 'viewport' && basis !== 'container') return
  if (typeof mobile !== 'number' || !Number.isInteger(mobile) || mobile < GRID_BREAKPOINT_LIMITS.mobile.min || mobile > GRID_BREAKPOINT_LIMITS.mobile.max
    || typeof tablet !== 'number' || !Number.isInteger(tablet) || tablet < GRID_BREAKPOINT_LIMITS.tablet.min || tablet > GRID_BREAKPOINT_LIMITS.tablet.max || tablet <= mobile) return
  if (basis === 'viewport' && mobile === GRID_BREAKPOINT_DEFAULTS.mobile && tablet === GRID_BREAKPOINT_DEFAULTS.tablet) return
  return { basis, mobile, tablet }
}
