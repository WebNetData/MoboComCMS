import type { BuilderSection } from './builder'
import type { AdvancedStyle } from './builder-style'

/** Stable document IDs only. Never turn a free-form selector or anchor into CSS. */
export const isScrollSource = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id)

export function scrollSourceId(adv?: AdvancedStyle) {
  const timing = adv?.timing
  return timing?.timeline === 'linked' && isScrollSource(timing.sourceSection) ? timing.sourceSection : undefined
}

/** A named view timeline only reaches siblings within this one rendered design.
 * Missing or conditional sources must not bind to a clock in an outer template. */
export function sectionClocks(sections: BuilderSection[]) {
  const requests = new Set<string>()
  function collect(style?: AdvancedStyle) {
    const id = scrollSourceId(style)
    if (id) requests.add(id)
  }
  for (const section of sections) {
    collect(section.adv)
    for (const column of section.columns) {
      collect(column.adv)
      for (const widget of column.widgets) collect(widget.adv)
    }
  }
  if (!requests.size) return
  const available = new Map(sections.map(section => [section.id, section]))
  const sources = new Map<string, string>()
  const style: Record<string, string> = {}
  for (const id of requests) {
    const source = available.get(id)
    const key = '--br-clock-' + id
    if (!source) {
      style[key] = 'view()'
      continue
    }
    const clock = '--br-from-' + id
    sources.set(id, clock)
    let value = clock
    if (source.style.hideOn === 'mobile') value = `var(--br-guard-mobile, ${value})`
    if (source.style.hideOn === 'desktop') value = `var(--br-guard-desktop, ${value})`
    if (source.adv?.hiddenT) value = `var(--br-guard-tablet, ${value})`
    style[key] = `var(--br-guard-unsupported, ${value})`
  }
  if (sources.size) style.timelineScope = [...sources.values()].join(', ')
  return { sources, style }
}

/** A copied template can rebind only to sections copied along with it. */
export function relinkScrollSource(adv: AdvancedStyle | undefined, ids: Map<string, string>) {
  const source = scrollSourceId(adv)
  if (!source || !adv) return {}
  const timing = { ...adv.timing }
  const replacement = ids.get(source)
  if (replacement) timing.sourceSection = replacement
  else {
    delete timing.timeline
    delete timing.sourceSection
  }
  const copy: AdvancedStyle = { ...adv, timing }
  if (!Object.keys(timing).length) delete copy.timing
  return { adv: copy }
}
