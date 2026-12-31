import { DEFAULT_SETTINGS, isFormFieldId, normalizeStyle, WIDTHS, type FieldWidth, type FormDefinition, type FormStyle } from '@/modules/forms/domain/forms'

const controlOptions = {
  inputs: ['square', 'rounded', 'line'],
  labels: ['small', 'medium', 'large'],
  buttons: ['square', 'rounded', 'pill'],
  actions: ['start', 'center', 'end', 'stretch'],
  transition: ['none', 'fade', 'rise', 'slide'],
} as const

type Controls = { [K in keyof typeof controlOptions]?: typeof controlOptions[K][number] }
export type FormAppearance = Partial<FormStyle> & Controls
export type FieldAppearance = Pick<Controls, 'inputs' | 'labels'> & { width?: FieldWidth }
type FieldOverrides = Record<string, FieldAppearance>

/** A placement may point at another form later. Never carry a matching
 * field ID across forms or turn imported values into arbitrary classes. */
export function fieldOverrides(value: unknown, slug: string): FieldOverrides {
  if (!/^[a-z][a-z0-9-]{1,79}$/.test(slug) || typeof value !== 'string' || !value || value.length > 8192) return {}
  let raw: { slug?: unknown; fields?: Record<string, unknown> }
  try { raw = JSON.parse(value) } catch { return {} }
  if (raw?.slug !== slug || !raw.fields || typeof raw.fields !== 'object' || Array.isArray(raw.fields)) return {}
  const rows = Object.entries(raw.fields)
  if (rows.length > 60) return {}
  const fields: FieldOverrides = {}
  for (const [id, row] of rows) {
    if (!isFormFieldId(id)) continue
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue
    const data = row as Record<string, unknown>
    const width = WIDTHS.find(item => item === data.width)
    const labels = controlOptions.labels.find(item => item === data.labels)
    const inputs = controlOptions.inputs.find(item => item === data.inputs)
    if (width || labels || inputs) fields[id] = { width, labels, inputs }
  }
  return fields
}

export function fieldAppearanceValue(value: unknown, slug: string) {
  const fields = fieldOverrides(value, slug)
  return Object.keys(fields).length ? JSON.stringify({ slug, fields }) : ''
}

export function fieldPresentation(value: unknown, slug: string) {
  const fields = fieldOverrides(value, slug)
  if (!Object.keys(fields).length) return
  return Object.fromEntries(Object.entries(fields).map(([id, { width, inputs, labels }]) => [
    id, { width, className: [inputs && `br-field-inputs-${inputs}`, labels && `br-field-labels-${labels}`].filter(Boolean).join(' ') },
  ]))
}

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
