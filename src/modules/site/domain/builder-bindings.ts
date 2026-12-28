import type { BuilderWidget, WidgetType } from './builder'
import { DYNAMIC_FIELDS, type BuilderValues, type DynamicField } from './builder-surfaces'

const TARGETS = {
  heading: ['text'],
  image: ['src', 'alt', 'href', 'label'],
  button: ['label', 'href', 'secondaryLabel', 'secondaryHref'],
} as const
export type BindingTarget = typeof TARGETS[keyof typeof TARGETS][number]
const TEXT_FIELDS = DYNAMIC_FIELDS.filter(field => field !== 'cover' && field !== 'url')

export function bindingTargets(type: WidgetType): readonly BindingTarget[] {
  return type === 'heading' || type === 'image' || type === 'button' ? TARGETS[type] : []
}

export function bindingSources(target: BindingTarget): readonly DynamicField[] {
  if (target === 'src') return ['cover']
  if (target === 'href' || target === 'secondaryHref') return ['url']
  return TEXT_FIELDS
}

function sourceFor(target: BindingTarget, input: Record<string, unknown>) {
  const value = input[target + 'Source']
  if (typeof value !== 'string' || !value) return
  return bindingSources(target).find(field => field === value)
}

/** Manual values stay in their original locale fields. Persist only active
 * bindings and plain text decorations, including intentional spacing. */
export function readBindings(type: WidgetType, input: Record<string, unknown>, props: BuilderWidget['props']) {
  for (const target of bindingTargets(type)) {
    const field = sourceFor(target, input)
    if (!field) continue
    props[target + 'Source'] = field
    if (field === 'cover' || field === 'url') continue
    for (const suffix of ['Before', 'After']) {
      const value = input[target + suffix]
      if (typeof value === 'string' && value) props[target + suffix] = value.slice(0, 80)
    }
  }
}

export function setBinding(widget: BuilderWidget, target: BindingTarget, source: string) {
  if (!bindingTargets(widget.type).includes(target)) return widget.props
  const next = { ...widget.props }
  const field = bindingSources(target).find(value => value === source)
  if (field) next[target + 'Source'] = field
  else delete next[target + 'Source']
  if (!field || field === 'cover' || field === 'url') {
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
export function resolveBindings(widget: BuilderWidget, values: BuilderValues | undefined,
  safeSrc: (value: string) => string) {
  const props = widget.props
  if (!values) return props
  let projected: BuilderWidget['props'] | undefined
  for (const target of bindingTargets(widget.type)) {
    const field = sourceFor(target, props)
    if (!field) continue
    const value = values[field]?.trim()
    if (!value) continue
    const address = field === 'cover' || field === 'url'
    const result = address ? entryAddress(value, safeSrc) : (props[target + 'Before'] || '') + value + (props[target + 'After'] || '')
    if (!result) continue
    projected ??= { ...props }
    projected[target] = result
    // Owner values have already been localized for the current visitor.
    if (target === 'text' || target === 'label' || target === 'secondaryLabel') projected[target + 'En'] = result
  }
  return projected ?? props
}
