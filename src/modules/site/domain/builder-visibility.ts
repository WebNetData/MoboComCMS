import type { BuilderDoc } from './builder'
import { readWeeklyDisplay, displayWindow, type WeeklyDisplay } from './builder-weekly'
import { hasOwner, protectedWidget } from './builder-layout'
import { ENTRY_FIELDS, entryText, validSpecKey, type BuilderValues } from './builder-surfaces'

export const DISPLAY_MODULES = ['journal','store','music','cinema','games','software','forum','community','membership','businesses','prompt-master'] as const
export const DISPLAY_AUDIENCES = ['guests','logged-in','members'] as const
export type DisplayAudienceRule = typeof DISPLAY_AUDIENCES[number]
/** The request's presentation audience. This is deliberately separate from authorization. */
export type DisplayAudience = 'guest' | 'logged-in' | 'member'
export type DisplayRule = {
  locale?: 'fa' | 'en'
  module?: typeof DISPLAY_MODULES[number]
  audience?: DisplayAudienceRule
  entry?: { field: typeof ENTRY_FIELDS[number]; test: 'present' | 'missing'; specKey?: string }
  startsAt?: string
  endsAt?: string
  weekly?: WeeklyDisplay
}

export function displayFields(raw: unknown): { display?: DisplayRule } {
  if (raw == null) return {}
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid display rule')
  const value = raw as Record<string, unknown>, display: DisplayRule = {}
  if (value.weekly !== undefined) display.weekly = readWeeklyDisplay(value.weekly)
  if (value.entry !== undefined) {
    if (!value.entry || typeof value.entry !== 'object' || Array.isArray(value.entry)) throw new Error('Invalid entry condition')
    const entry = value.entry as Record<string, unknown>
    const field = ENTRY_FIELDS.find(key => key === entry.field)
    if (!field || (entry.test !== 'present' && entry.test !== 'missing')) throw new Error('Invalid entry condition')
    display.entry = { field, test: entry.test }
    if (field === 'productSpec' && entry.specKey !== undefined && entry.specKey !== '') {
      if (!validSpecKey(entry.specKey)) throw new Error('Invalid specification key')
      display.entry.specKey = entry.specKey
    }
  }
  if (value.locale) {
    if (value.locale !== 'fa' && value.locale !== 'en') throw new Error('Invalid display language')
    display.locale = value.locale
  }
  if (value.module) {
    const module = DISPLAY_MODULES.find(id => id === value.module)
    if (!module) throw new Error('Invalid display module')
    display.module = module
  }
  if (value.audience !== undefined) {
    const audience = DISPLAY_AUDIENCES.find(id => id === value.audience)
    if (!audience) throw new Error('Invalid display audience')
    display.audience = audience
  }
  for (const key of ['startsAt','endsAt'] as const) {
    const stamp = value[key]
    if (!stamp) continue
    if (typeof stamp !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(stamp) || !Number.isFinite(Date.parse(stamp))) throw new Error('Invalid display date')
    display[key] = new Date(stamp).toISOString()
  }
  if (display.startsAt && display.endsAt && display.endsAt <= display.startsAt) throw new Error('پایان نمایش باید بعد از شروع باشد')
  return Object.keys(display).length ? { display } : {}
}

/** Presentation only. Authorization and sensitive data always stay with the feature owner. */
export function visibleDesign(doc: BuilderDoc, locale: 'fa' | 'en', modules: Record<string, boolean>, now = Date.now(), entry?: BuilderValues, audience: DisplayAudience = 'guest'): BuilderDoc {
  // An archive or an empty preview has no entry. Neither condition applies there.
  const matches = ({ field, test, specKey }: NonNullable<DisplayRule['entry']>) =>
    !!entry && (field !== 'productSpec' || validSpecKey(specKey))
    && Boolean(entryText(entry, field, specKey)?.trim()) === (test === 'present')
  const audienceMatches = (rule?: DisplayAudienceRule) => !rule
    || (rule === 'guests' && audience === 'guest')
    || (rule === 'logged-in' && (audience === 'logged-in' || audience === 'member'))
    || (rule === 'members' && audience === 'member')
  const inTime = (rule: DisplayRule) => {
    if (!rule.weekly && !rule.startsAt && !rule.endsAt) return true
    const { start, end } = displayWindow(rule, now)
    return start <= now && now < end
  }
  const allows = (rule?: DisplayRule) => !rule || (audienceMatches(rule.audience) && (!rule.locale || rule.locale === locale)
    && (!rule.entry || matches(rule.entry))
    && (!rule.module || modules[rule.module] === true)
    && inTime(rule))
  const keepVisible = <T extends { adv?: { hiddenT?: boolean; widthVisibility?: unknown } }>(element: T) => {
    if (!element.adv?.hiddenT && !element.adv?.widthVisibility) return element
    const adv = { ...element.adv }
    delete adv.hiddenT
    delete adv.widthVisibility
    return { ...element, adv }
  }
  return { ...doc, sections: doc.sections.flatMap(section => {
    const showSection = allows(section.display)
    if (!showSection && !section.columns.some(hasOwner)) return []
    const columns = section.columns.flatMap(column => {
      const showColumn = showSection && allows(column.display)
      if (!showColumn && !hasOwner(column)) return []
      const widgets = column.widgets.flatMap(w => {
        if (protectedWidget(w.type)) return [keepVisible(w)]
        return showColumn && allows(w.display) ? [w] : []
      })
      return widgets.length || !column.widgets.length ? [{ ...(hasOwner(column) ? keepVisible(column) : column), widgets }] : []
    })
    return columns.length ? [{ ...(columns.some(hasOwner) ? keepVisible(section) : section), columns }] : []
  }) }
}
