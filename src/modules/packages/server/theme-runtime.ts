import { logEvent } from '@/platform/observability/logger'
import type { ErrorEntry } from '@/platform/observability/metrics'
import { themeSectionTargets } from '@/modules/site/config/types'
import type { ThemeRuntimeEvent, ThemeRuntimeScope } from '@/themes/section-status'

const sectionPrefix = 'appearance.section_render_failed.'
const packageEvent = 'appearance.package_render_failed'
const repeatInterval = 30_000
const processState = globalThis as typeof globalThis & { __mobocomAppearanceFailures?: Map<ThemeRuntimeScope, number> }
const failures = (processState.__mobocomAppearanceFailures ??= new Map())

/** Repeated failures of one optional layer share a sample window per web process. */
export function recordThemeRuntimeFailure(scope: ThemeRuntimeScope) {
  const now = Date.now()
  const last = failures.get(scope)
  if (last !== undefined && now - last < repeatInterval) return
  failures.set(scope, now)
  if (scope === 'package-layer') {
    logEvent('error', packageEvent, { message: 'بخش نمایشی بسته‌ها بارگیری نشد.' })
  } else {
    logEvent('error', sectionPrefix + scope, { message: 'قالب مستقل هنگام نمایش بارگیری نشد.' })
  }
}

export function themeRuntimeEvents(errors: Pick<ErrorEntry, 'event' | 'at'>[]): ThemeRuntimeEvent[] {
  const recent: ThemeRuntimeEvent[] = []
  for (const { event, at } of errors) {
    const scope = event === packageEvent ? 'package-layer' : themeSectionTargets.find(target => event === sectionPrefix + target)
    if (scope) recent.push({ scope, at })
    if (recent.length === 8) break
  }
  return recent
}
