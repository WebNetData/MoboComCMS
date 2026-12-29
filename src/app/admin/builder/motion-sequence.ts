import type { BuilderDoc, BuilderWidget } from '@/modules/site/domain/builder'
import { compactContainers } from '@/modules/site/domain/builder-layout'
import { validateAdvancedStyle, type AdvancedStyle } from '@/modules/site/domain/builder-style'

export type SequenceOptions = {
  trigger: 'load' | 'view'
  source?: string
  effect: NonNullable<AdvancedStyle['motion']> | 'keep'
  order: 'forward' | 'reverse' | 'center' | 'edges' | 'selection'
  start: number
  step: number
  duration: number
}

export function defaultSequence(trigger: SequenceOptions['trigger']): SequenceOptions {
  return { trigger, effect: 'up', order: 'forward', start: 0,
    step: trigger === 'load' ? 120 : 12, duration: trigger === 'load' ? 600 : 45 }
}

function bounded(value: number, min: number, max: number) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : min
}

function phase(index: number, last: number, order: SequenceOptions['order']) {
  if (order === 'reverse') return last - index
  if (order === 'edges') return Math.min(index, last - index)
  if (order === 'center') return Math.floor(Math.abs(index - last / 2))
  return index
}

/** Use the same computed tracks for preview and commit. Scale from the origin
 * to fit the CSS bounds so overflow does not pile up at the last delay. */
export function sequencePlan(count: number, options: SequenceOptions) {
  const load = options.trigger === 'load'
  const limit = load ? 3000 : 100
  const start = bounded(options.start, 0, load ? limit : limit - 1)
  const step = bounded(options.step, 0, limit)
  const duration = bounded(options.duration, load ? 100 : 1, limit)
  const last = count - 1
  const furthest = options.order === 'center' || options.order === 'edges' ? Math.floor(last / 2) : last
  const extent = start + step * Math.max(0, furthest) + (load ? 0 : duration)
  const scale = extent > limit ? limit / extent : 1
  const tracks = Array.from({ length: count }, (_, index) => {
    const offset = start + step * phase(index, last, options.order)
    const from = Math.min(load ? limit : limit - 1, Math.round(offset * scale))
    const end = load ? from + duration : Math.max(from + 1, Math.round((offset + duration) * scale))
    return { start: from, end }
  })
  return { tracks, compressed: scale < 1 }
}

export function sequenceWidgets(doc: BuilderDoc, selection: ReadonlySet<string>, order: SequenceOptions['order']) {
  // A group occupies the position of its first member, even when the stored
  // widget list is interleaved. Selection order instead follows checkbox clicks.
  const widgets = doc.sections.flatMap(section => section.columns.flatMap(column =>
    compactContainers(column).widgets.filter(w => selection.has(w.id))))
  if (order !== 'selection') return widgets
  const byId = new Map(widgets.map(widget => [widget.id, widget]))
  return Array.from(selection, id => byId.get(id)).filter((w): w is BuilderWidget => !!w)
}

export function sequenceEdits(doc: BuilderDoc, selection: ReadonlySet<string>, options: SequenceOptions) {
  const choice = options.trigger === 'view' ? options.source : undefined
  const section = doc.sections.find(item => choice === 'linked:' + item.id)
  if (choice && choice !== 'keep' && choice !== 'layer' && choice !== 'section' && !section) {
    return (widget: BuilderWidget) => widget
  }
  const members = new Set(section?.columns.flatMap(column => column.widgets.map(widget => widget.id)))
  const widgets = sequenceWidgets(doc, selection, options.order)
  const { tracks } = sequencePlan(widgets.length, options)
  const byId = new Map(widgets.map((widget, i) => [widget.id, tracks[i]]))
  return (widget: BuilderWidget) => {
    const track = byId.get(widget.id)
    if (!track) return widget
    const motion = options.effect === 'keep' ? widget.adv?.motion ?? 'up' : options.effect
    const source = !choice || choice === 'keep' ? {}
      : section && !members.has(widget.id) ? { timeline: 'linked', sourceSection: section.id }
      : { timeline: choice === 'layer' ? undefined : 'section', sourceSection: undefined }
    const timing = options.trigger === 'load'
      ? { ...widget.adv?.timing, trigger: 'load', duration: track.end - track.start, delay: track.start }
      : { ...widget.adv?.timing, ...source, trigger: 'view', entry: [track.start, track.end] }
    return withAppearance(widget, validateAdvancedStyle({ ...widget.adv, motion, timing }))
  }
}

export function removeEntry(widget: BuilderWidget) {
  if (!widget.adv?.motion) return widget
  return withAppearance(widget, validateAdvancedStyle({ ...widget.adv, motion: undefined }))
}

function withAppearance(widget: BuilderWidget, adv?: AdvancedStyle) {
  return JSON.stringify(adv) === JSON.stringify(validateAdvancedStyle(widget.adv)) ? widget : { ...widget, adv }
}
