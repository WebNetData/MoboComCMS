import { getSiteConfigFrom, SITE_KEY } from '@/modules/site/config/store'
import { validateSite } from '@/modules/site/config/validation'
import { PackageError, type PackageManifest } from '@/modules/packages/domain/format'
import { isPackagedSectionThemeId, type PackageReader } from './persistence'
import { isSectionThemeId } from '@/themes/registry'
import { themeDesign } from './theme-design'

// Read the current site document inside the same transaction as package/index writes.
export async function syncSiteTheme(reader: PackageReader, manifest: PackageManifest | null, options: { removeId?: string; activate?: boolean } = {}) {
  const design = manifest?.design
  if (design?.sectionTarget !== undefined) {
    if (options.activate) throw new PackageError('قالب بخش را از استودیو به بخش مقصد اختصاص دهید.')
    return
  }
  if (manifest && (isSectionThemeId(manifest.id) || isSectionThemeId(manifest.design?.extends) || await isPackagedSectionThemeId(manifest.design?.extends, reader))) {
    throw new PackageError('Section themes cannot be installed or activated as global themes')
  }
  if (manifest && !manifest.design) throw new PackageError('the theme design could not be added to Site Studio')
  const site = structuredClone(await getSiteConfigFrom(reader, true))
  const id = manifest?.id || options.removeId!
  const others = site.themes.filter(theme => theme.id !== id)
  site.themes = manifest && design ? [...others, { ...themeDesign(manifest, design), extends: design.extends || 'clean' }] : others
  if (!manifest && site.themeId === id) site.themeId = 'clean'
  if (manifest && options.activate) site.themeId = id
  if (site.themes.length > 20) throw new PackageError('Site Studio already holds 20 custom themes; remove one first')
  if (!validateSite(site)) throw new PackageError('the theme design could not be added to Site Studio')
  await reader.setting.upsert({ where: { key: SITE_KEY }, create: { key: SITE_KEY, value: JSON.stringify(site) }, update: { value: JSON.stringify(site) } })
}
