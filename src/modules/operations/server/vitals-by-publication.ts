import { isItemType, ITEM_MODULE } from '@/modules/content/domain/items'
import { localizedRequest } from '@/modules/content/domain/publication-locales'
import { toInternalPath, type RouteAliases } from '@/shared/routing/aliases'
import { percentile, type CoreWebVital, type VitalGroup } from '@/modules/operations/domain/web-vitals'

type Sample = { page: string; kind: string; value: number }
type PublicRoute = { base: string; module: string; name: string }

export function vitalsByPublication(rows: readonly Sample[], routes: readonly PublicRoute[], aliases: RouteAliases): VitalGroup[] {
  const byBase = new Map(routes.map(route => [route.base, route.module]))
  const labels = new Map(routes.map(route => [route.module, route.name]))
  labels.set('home', 'صفحهٔ اصلی')
  labels.set('pages', 'برگه‌ها')
  labels.set('forms', 'فرم‌ها')
  labels.set('other', 'سایر مسیرها')
  const locations = new Map<string, { locale: string; section: string; name: string }>()
  const groups = new Map<string, { location: { locale: string; section: string; name: string }; values: Record<CoreWebVital, number[]> }>()
  for (const { page, kind, value } of rows) {
    if (kind !== 'LCP' && kind !== 'CLS' && kind !== 'INP') continue
    let location = locations.get(page)
    if (!location) {
      // Stored paths anonymize numeric segments. The locale router expects a numeric catalog ID.
      const path = page.replace(/\/:id(?=\/|$)/g, '/1')
      const edition = localizedRequest(path)
      const canonical = edition?.guardPath ?? toInternalPath(path, aliases)
      const base = '/' + (canonical.split('/')[1] ?? '')
      const [, , catalog, item] = edition ? path.split('/') : []
      const section = catalog === 'catalog' && isItemType(item) ? ITEM_MODULE[item]
        : base === '/' ? 'home'
        : base === '/p' ? 'pages'
        : base === '/forms' ? 'forms'
        : byBase.get(base) ?? 'other'
      location = { locale: edition?.locale ?? 'fa', section, name: labels.get(section) ?? section }
      locations.set(page, location)
    }
    const key = location.locale + '/' + location.section
    let group = groups.get(key)
    if (!group) {
      group = { location, values: { LCP: [], INP: [], CLS: [] } }
      groups.set(key, group)
    }
    group.values[kind].push(value)
  }
  const measure = (values: number[]) => ({ count: values.length, p75: values.length ? percentile(values, 75) : null })
  return [...groups.values()].map(({ location, values }) => ({
    ...location,
    metrics: { LCP: measure(values.LCP), INP: measure(values.INP), CLS: measure(values.CLS) },
  })).sort((a, b) => a.locale.localeCompare(b.locale) || a.name.localeCompare(b.name, 'fa') || a.section.localeCompare(b.section))
}
