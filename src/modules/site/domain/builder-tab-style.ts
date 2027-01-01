import { validateAdvancedStyle, type AdvancedStyle } from './builder-style'

// Local blocks carry their own appearance. Never inherit visibility, scripts,
// custom selectors, section timelines or references to another document.
const fields = [
  'padding', 'paddingT', 'paddingM', 'margin', 'marginT', 'marginM',
  'alignT', 'alignM', 'fontSize', 'fontSizeT', 'fontSizeM', 'fontWeight',
  'lineHeight', 'letterSpacing', 'color', 'bg', 'bg2', 'bgAngle', 'gradient',
  'borderWidth', 'borderStyle', 'borderColor', 'radius', 'shadow',
  'surface', 'textFx', 'headingFill', 'hover', 'motion', 'loop',
] as const satisfies readonly (keyof AdvancedStyle)[]

export function tabBlockStyle(input: unknown): AdvancedStyle | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const raw = input as Record<string, unknown>
  const local = Object.fromEntries(fields.filter(key => Object.hasOwn(raw, key)).map(key => [key, raw[key]]))
  if (raw.timing && typeof raw.timing === 'object' && !Array.isArray(raw.timing)) {
    const timing = raw.timing as Record<string, unknown>
    const allowed = ['trigger', 'duration', 'delay', 'entry', 'easing', 'loopDuration', 'iterations',
      'hoverDuration', 'breakpoints', 'disabled', 'disabledByEffect', 'byDevice']
    local.timing = Object.fromEntries(allowed.map(key => [key, timing[key]]))
  }
  return validateAdvancedStyle(local)
}
