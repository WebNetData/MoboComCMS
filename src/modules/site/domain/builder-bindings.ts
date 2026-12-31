import type { BuilderWidget, JsonItem } from './builder'
import { DYNAMIC_FIELDS, LINK_FIELDS, entryText, isLinkField, validSpecKey, type BuilderValues, type DynamicField } from './builder-surfaces'

const TARGETS = {
  hero: ['eyebrow', 'title', 'text', 'src', 'alt', 'label', 'href', 'secondaryLabel', 'secondaryHref'],
  cta: ['title', 'text', 'label', 'href'],
  hotspots: ['src', 'alt'],
  'hotspot-point': ['title', 'text', 'href'],
  heading: ['text'],
  image: ['src', 'alt', 'href', 'label'],
  button: ['label', 'href', 'secondaryLabel', 'secondaryHref'],
} as const
export type BindingOwner = Pick<BuilderWidget, 'type' | 'props'> | { type: 'hotspot-point'; props: JsonItem }
export type BindingTarget = typeof TARGETS[keyof typeof TARGETS][number]
const TEXT_FIELDS = DYNAMIC_FIELDS.filter(field => field !== 'cover' && !isLinkField(field))

export function bindingTargets(type: BindingOwner['type']): readonly BindingTarget[] {
  if (type === 'hero' || type === 'cta') return TARGETS[type]
  if (type === 'heading' || type === 'image' || type === 'button' || type === 'hotspots' || type === 'hotspot-point') return TARGETS[type]
  return []
}

export function bindingSources(target: BindingTarget): readonly DynamicField[] {
  if (target === 'src') return ['cover']
  if (target === 'href' || target === 'secondaryHref') return LINK_FIELDS
  return TEXT_FIELDS
}

function sourceFor(target: BindingTarget, input: Record<string, unknown>) {
  const value = input[target + 'Source']
  if (typeof value !== 'string' || !value) return
  return bindingSources(target).find(field => field === value)
}

/** Manual values stay in their original locale fields. Persist only active
 * bindings and plain text decorations, including intentional spacing. */
export function readBindings(type: BindingOwner['type'], input: Record<string, unknown>, props: BuilderWidget['props']) {
  for (const target of bindingTargets(type)) {
    const field = sourceFor(target, input)
    if (!field) continue
    props[target + 'Source'] = field
    const key = input[target + 'SpecKey']
    if (field === 'productSpec' && validSpecKey(key)) props[target + 'SpecKey'] = key
    if (field === 'cover' || isLinkField(field)) continue
    for (const suffix of ['Before', 'After']) {
      const value = input[target + suffix]
      if (typeof value === 'string' && value) props[target + suffix] = value.slice(0, 80)
    }
  }
}

/** Point data travels inside the item list. Drop stale binding keys before
 * reusing the normal source and decoration checks, leaving marker data intact. */
export function readPointBindings(point: JsonItem) {
  const clean = { ...point }
  for (const key of Object.keys(clean)) {
    if (/(?:Source|Before|After|SpecKey)$/.test(key)) delete clean[key]
  }
  readBindings('hotspot-point', point, clean)
  return clean
}

export function setBinding(widget: BindingOwner, target: BindingTarget, source: string) {
  if (!bindingTargets(widget.type).includes(target)) return widget.props
  const next = { ...widget.props }
  const field = bindingSources(target).find(value => value === source)
  if (field) next[target + 'Source'] = field
  else delete next[target + 'Source']
  if (field !== 'productSpec') delete next[target + 'SpecKey']
  if (!field || field === 'cover' || isLinkField(field)) {
    delete next[target + 'Before']
    delete next[target + 'After']
  }
  return next
}

function entryAddress(value: string, safeSrc: (value: string) => string) {
  const address = safeSrc(value)
  if (!address || address.startsWith('/')) return address
  try {
    const url = new URL(address)
    return url.protocol === 'https:' && url.hostname && !url.username && !url.password ? address : ''
  } catch {
    return ''
  }
}

/** Operate on a temporary projection. Never put sample data into a document.
 * Public entry URLs, like covers, may only use a local path or HTTPS. */
export function resolveBindings(widget: BindingOwner, values: BuilderValues | undefined,
  safeSrc: (value: string) => string) {
  const props = widget.props
  if (!values) return props
  let projected: BuilderWidget['props'] | undefined
  for (const target of bindingTargets(widget.type)) {
    const field = sourceFor(target, props)
    if (!field) continue
    const value = entryText(values, field, props[target + 'SpecKey'])?.trim()
    if (!value) continue
    const address = field === 'cover' || isLinkField(field)
    const result = address ? entryAddress(value, safeSrc) : (props[target + 'Before'] || '') + value + (props[target + 'After'] || '')
    if (!result) continue
    projected ??= { ...props }
    projected[target] = result
    // Owner values have already been localized for the current visitor.
    if (target === 'eyebrow' || target === 'title' || target === 'text' || target === 'label' || target === 'secondaryLabel') projected[target + 'En'] = result
  }
  return projected ?? props
}
