import { logEvent } from '@/platform/observability/logger'
import { recordError, type ErrorEntry } from '@/platform/observability/metrics'
import { themeSectionTargets } from '@/modules/site/config/types'
import type { ThemeRuntimeEvent, ThemeRuntimeScope } from '@/themes/section-status'

const sectionPrefix = 'appearance.section_render_failed.'
const packageEvent = 'appearance.package_render_failed'
const browserPrefix = 'appearance.browser_layer_report.'
const repeatInterval = 30_000
const processState = globalThis as typeof globalThis & { __mobocomAppearanceFailures?: Map<ThemeRuntimeScope, number>; __mobocomBrowserAppearanceFailures?: Map<ThemeRuntimeScope, number> }
const failures = (processState.__mobocomAppearanceFailures ??= new Map())

const browserFailures = (processState.__mobocomBrowserAppearanceFailures ??= new Map())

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

export function recordBrowserAppearanceFailure(value: unknown) {
  const scope = value === 'package-layer' ? value : themeSectionTargets.find(target => target === value)
  if (!scope) return

  const now = Date.now()
  const last = browserFailures.get(scope)
  if (last !== undefined && now - last < 5 * 60_000) return
  browserFailures.set(scope, now)
  recordError(browserPrefix + scope, scope === 'package-layer'
    ? 'مرورگر به شیوه‌نامهٔ نمایشی بسته‌ها دسترسی نداشت.'
    : 'مرورگر اعمال نشدن استایل درون‌خطی قالب را گزارش کرد.')
}

type RuntimeEntry = Pick<ErrorEntry, 'event' | 'at'>

function collectEvents(errors: RuntimeEntry[], prefix: string, packageCategory: string): ThemeRuntimeEvent[] {
  const recent: ThemeRuntimeEvent[] = []
  for (const { event, at } of errors) {
    const scope = event === packageCategory ? 'package-layer' : themeSectionTargets.find(target => event === prefix + target)
    if (scope) recent.push({ scope, at })
    if (recent.length === 8) break
  }
  return recent
}

export function themeRuntimeEvents(errors: RuntimeEntry[]) {
  return collectEvents(errors, sectionPrefix, packageEvent)
}

export function browserAppearanceEvents(errors: RuntimeEntry[]) {
  return collectEvents(errors, browserPrefix, browserPrefix + 'package-layer')
}
