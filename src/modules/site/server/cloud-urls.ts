import { cache } from 'react'
import { isModuleEnabled } from '@/extensions/server/modules'
import { CLOUD_ENTRIES } from '@/modules/site/domain/section-hosts'
import { closedSectionPlugins, loadMaintenance } from '@/modules/site/server/maintenance'
import { loadRouteAliases, loadSectionHosts, sectionHostsOrigin } from '@/modules/site/server/routes'
import { siteBase } from '@/modules/site/server/seo'
import { toPublicPath } from '@/platform/routing/aliases'

const cloudSectionHosts = cache(() => loadSectionHosts().catch(() => null))

/** The optional section host is an entry point. The main site owns publication. */
export const cloudCanonicalUrls = cache(async () => {
  const [base, aliases] = await Promise.all([siteBase(), loadRouteAliases()])
  return new Map(CLOUD_ENTRIES.map(({ base: path }) =>
    [path, new URL(toPublicPath(path, aliases), base).href]))
})

export async function cloudRequestOrigin(host: string | null) {
  if (!host || !/^[a-z0-9.-]+(?::\d{1,5})?$/i.test(host)) return null
  const configuration = await cloudSectionHosts()
  const configured = configuration?.hosts['/cloud']
  if (!configured || configured !== host.toLowerCase().split(':')[0]) return null
  const main = sectionHostsOrigin()
  return main ? `${new URL(main).protocol}//${configured}` : null
}

export async function cloudEntryCanonicalTargets() {
  const [configuration, canonicals] = await Promise.all([cloudSectionHosts(), cloudCanonicalUrls()])
  const origin = sectionHostsOrigin()
  const host = configuration?.hosts['/cloud']
  const targets = new Map<string, string>()
  if (!host || !origin) return targets
  const cloud = `${new URL(origin).protocol}//${host}`
  for (const { base, path } of CLOUD_ENTRIES) {
    const canonical = canonicals.get(base)
    if (canonical) targets.set(cloud + path, canonical)
  }
  return targets
}

export async function publicCloudCanonicalUrls(): Promise<ReadonlyMap<string, string>> {
  const [enabled, closed, maintenance] = await Promise.all([
    isModuleEnabled('hosting'), closedSectionPlugins(), loadMaintenance(),
  ])
  return enabled && !closed.has('hosting') && !maintenance.site.enabled ? cloudCanonicalUrls() : new Map()
}

export async function cloudCanonicalUrl(path: string) {
  const url = (await cloudCanonicalUrls()).get(path)
  if (!url) throw new Error('Expected a registered public Cloud route')
  return url
}
