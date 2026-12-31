/** A publication window limits a published template. Drafts never become public by a clock change. */
export type TemplateWindow = { startsAt?: string; endsAt?: string }
type Timed = { status: 'published' | 'draft'; window?: TemplateWindow }

export function readTemplateWindow(raw: unknown): TemplateWindow | undefined {
  if (raw == null) return
  if (typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).some(k => k !== 'startsAt' && k !== 'endsAt')) {
    throw new Error('بازهٔ نمایش معتبر نیست')
  }
  const result: TemplateWindow = {}
  for (const key of ['startsAt', 'endsAt'] as const) {
    const value = (raw as Record<string, unknown>)[key]
    if (value === undefined) continue
    if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
      || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) throw new Error('تاریخ نمایش معتبر نیست')
    result[key] = value
  }
  if (!result.startsAt && !result.endsAt) throw new Error('زمان شروع یا پایان را تعیین کنید')
  if (result.startsAt && result.endsAt && result.startsAt >= result.endsAt) throw new Error('پایان نمایش باید بعد از شروع باشد')
  return result
}

export function inTemplateWindow(template: Timed, now: number) {
  const span = template.window
  if (!span) return true
  return template.status === 'published' && (!span.startsAt || Date.parse(span.startsAt) <= now)
    && (!span.endsAt || now < Date.parse(span.endsAt))
}

/** A future winner needs a deadline even on a native page without a rendered builder document. */
export function nextTemplateChange(templates: readonly Timed[], now: number) {
  let next: number | undefined
  for (const template of templates) {
    if (template.status !== 'published' || !template.window) continue
    for (const stamp of [template.window.startsAt, template.window.endsAt]) {
      const time = stamp && Date.parse(stamp)
      if (time && time > now && (next === undefined || time < next)) next = time
    }
  }
  return next
}
