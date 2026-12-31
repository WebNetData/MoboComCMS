import { DEFAULT_SETTINGS, normalizeStyle, type FormDefinition, type FormStyle } from '@/modules/forms/domain/forms'

const controlOptions = {
  inputs: ['square', 'rounded', 'line'],
  labels: ['small', 'medium', 'large'],
  buttons: ['square', 'rounded', 'pill'],
  actions: ['start', 'center', 'end', 'stretch'],
  transition: ['none', 'fade', 'rise', 'slide'],
} as const

type Controls = { [K in keyof typeof controlOptions]?: typeof controlOptions[K][number] }
export type FormAppearance = Partial<FormStyle> & Controls

/** Keep the Forms settings and the Studio-only control classes separate. */
function parsePlacement(value: unknown): { style: Partial<FormStyle>; controls: Controls } {
  const empty = { style: {}, controls: {} }
  if (!value || typeof value !== 'string' || value.length > 320) return empty
  let raw: Record<string, unknown>
  try { raw = JSON.parse(value) } catch { return empty }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return empty
  const strings = Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'string'))
  const style = Object.entries(normalizeStyle(strings)).filter(([key, item]) =>
    item && typeof strings[key] === 'string' && strings[key].toLowerCase() === item)
  const controls = Object.entries(controlOptions).flatMap(([key, choices]) => {
    const choice = choices.find(v => v === strings[key])
    return choice ? [[key, choice]] : []
  })
  return { style: Object.fromEntries(style), controls: Object.fromEntries(controls) }
}

export function formOverrides(value: unknown): FormAppearance {
  const { style, controls } = parsePlacement(value)
  return { ...style, ...controls }
}

export function formAppearanceValue(value: unknown) {
  const overrides = formOverrides(value)
  return Object.keys(overrides).length ? JSON.stringify(overrides) : ''
}

export function formPlacement(form: FormDefinition, value: unknown) {
  const { style, controls } = parsePlacement(value)
  const frameClass = Object.entries(controls).map(([k, v]) => `br-form-${k}-${v}`).join(' ')
  if (!Object.keys(style).length) return { form, frameClass }
  const settings = form.settings ?? DEFAULT_SETTINGS
  const placed = { ...form, settings: { ...settings, style: { ...settings.style, ...style } } }
  return { form: placed, frameClass }
}
