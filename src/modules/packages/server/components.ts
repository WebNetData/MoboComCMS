import { cache } from 'react'
import { getSiteConfig } from '@/modules/site/config/store'
import { normalizeField, packageComponentId, type ComponentDef, type ComponentField } from '@/modules/site/domain/components'
import { fileFor } from '@/modules/packages/domain/format'
import { sanitizePackageCss, sanitizePackageHtml } from '@/modules/packages/domain/sanitize'
import { fileText, loadPackage, packageComponentOwners, packageIds, packageRevision, type StoredPackage } from './store'
import { packageAssetBase } from './runtime'
import { getPublicExtensionRuntime } from '@/extensions/server/state'
import { publicPackageCompatible } from './compatibility'
import type { ExtensionPublicState } from '@/platform/extensions/contracts'

type PackageComponentCatalog = {
  components: ComponentDef[]
  owners: Awaited<ReturnType<typeof packageComponentOwners>>
}
const memo = new Map<string, PackageComponentCatalog>()

async function active(themeId: string, runtime: Readonly<Record<string, ExtensionPublicState>>): Promise<StoredPackage[]> {
  const result: StoredPackage[] = []
  for (const id of await packageIds()) {
    const pkg = await loadPackage(id)
    if (!pkg || pkg.manifest.runtime !== 'declarative' || !pkg.manifest.components?.length || !publicPackageCompatible(pkg, runtime)) continue
    if (pkg.manifest.kind === 'plugin' ? pkg.enabled : pkg.manifest.id === themeId) result.push(pkg)
  }
  return result
}

/** Components offered by enabled declarative packages: their own template and style, typed fields, never a script. */
export const getPackageComponentCatalog = cache(async (locale: string): Promise<PackageComponentCatalog> => {
  const [rev, site] = await Promise.all([packageRevision(), getSiteConfig()])
  const dependencies = await getPublicExtensionRuntime()
  const key = `${rev}:${locale}:${site.themeId}:${Object.entries(dependencies).filter(([, state]) => state.enabled).map(([id]) => id).join(',')}`
  const cached = memo.get(key)
  if (cached) return cached
  const [packages, owners] = await Promise.all([active(site.themeId, dependencies), packageComponentOwners()])
  const components: ComponentDef[] = []
  for (const pkg of packages) {
    const id = pkg.manifest.id, base = packageAssetBase(id)
    for (const c of pkg.manifest.components || []) {
      const componentId = packageComponentId(id, c.name)
      const claims = owners.get(componentId)
      if (claims?.length !== 1 || claims[0].packageId !== id || claims[0].name !== c.name) continue
      const keys = new Set<string>()
      components.push({
        id: componentId, package: id,
        name: (locale === 'fa' ? c.title.fa : c.title.en) || c.name, category: c.category || pkg.manifest.name, description: c.description || '',
        fields: (c.fields || []).map(normalizeField).filter((f): f is ComponentField => !!f && !keys.has(f.key) && !!keys.add(f.key)).slice(0, 20),
        html: fileText(pkg, fileFor(c.template, locale)) || '',
        css: c.style ? sanitizePackageCss(fileText(pkg, c.style) || '', base) : '',
        js: '',
      })
    }
  }
  if (memo.size > 50) memo.clear()
  const catalog = { components, owners }
  memo.set(key, catalog)
  return catalog
})

/** A package component's HTML after its values are filled in: escaped values, then the package sanitizer. */
export const sanitizePackageComponent = (pkg: string, html: string) => sanitizePackageHtml(html, packageAssetBase(pkg))
