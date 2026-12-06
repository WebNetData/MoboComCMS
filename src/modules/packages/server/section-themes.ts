import { cache } from 'react'
import type { SiteConfig, ThemeSectionTarget } from '@/modules/site/config/types'
import { sectionThemeTargets } from '@/themes/registry'
import type { SectionThemeStatus } from '@/themes/section-status'
import { recordThemeRuntimeFailure } from './theme-runtime'
import { publicPackageCompatible } from './compatibility'
import type { StoredPackage } from './store'
import { isPackagedSectionThemeId, loadPackageFrom, readIndex, type PackageReader } from './store/persistence'
import { themeDesign } from './store/theme-design'
import { isSectionRepositoryReceipt } from '@/modules/repository/domain/section-release'
import { sectionRepositoryEntitled } from '@/modules/repository/server/client/section-entitlement'
import { getSiteConfigFrom } from '@/modules/site/config/store'
import { themeSectionTargets } from '@/modules/site/config/types'
import { isSectionPalette, PackageError, type PackageManifest } from '@/modules/packages/domain/format'

async function directPalette(pkg: StoredPackage | null, target: ThemeSectionTarget, reader?: PackageReader) {
  const design = pkg?.manifest.design
  if (!pkg || design?.sectionTarget !== target || design.sectionParent !== undefined || !publicPackageCompatible(pkg, {})) return
  const { manifest, sectionThemeSource: source } = pkg
  if (design.distribution === 'repository') {
    if (!isSectionRepositoryReceipt(source) || source.claim.slug !== manifest.id || source.claim.target !== target
        || source.claim.version !== manifest.version || source.claim.requiresCore !== (manifest.requiresCore || '')
        || !await sectionRepositoryEntitled(source, reader)) return
  } else if (source !== 'local-zip') return
  return themeDesign(manifest, design)
}

export async function resolveSectionChild(manifest: PackageManifest, reader?: PackageReader) {
  const design = manifest.design
  if (!design || design.sectionParent === undefined) return
  const { sectionTarget: target, sectionParent: parentId, overrides } = design
  const bundled = sectionThemeTargets[target].find(theme => theme.id === parentId)
  const parent = bundled ?? await directPalette(await loadPackageFrom(parentId, reader), target, reader)
  if (!parent?.lightColors) return
  const colors = { ...parent.colors, ...overrides.colors }
  const lightColors = { ...parent.lightColors, ...overrides.lightColors }
  if (!isSectionPalette(colors) || !isSectionPalette(lightColors)) return
  return { ...themeDesign(manifest, { radius: overrides.radius ?? parent.radius, colors, lightColors }), extends: parentId }
}

export async function assertSectionChild(manifest: PackageManifest, reader: PackageReader) {
  if (manifest.design?.sectionParent === undefined) return
  const resolved = await resolveSectionChild(manifest, reader)
  if (!resolved) throw new PackageError('قالب پایهٔ معتبر برای همین بخش و رنگ‌هایی با کنتراست کافی لازم است.')
  return resolved
}

async function sectionPalette(pkg: StoredPackage | null, target: ThemeSectionTarget, reader?: PackageReader) {
  const design = pkg?.manifest.design
  if (!pkg || !design || design.sectionParent === undefined) return directPalette(pkg, target, reader)
  if (design.sectionTarget !== target || pkg.sectionThemeSource !== 'local-zip' || !publicPackageCompatible(pkg, {})) return
  return resolveSectionChild(pkg.manifest, reader)
}
const loadSectionPalette = cache(async (id: string, target: ThemeSectionTarget) =>
  sectionPalette(await loadPackageFrom(id), target))

export async function resolveAvailableSectionTheme(site: Pick<SiteConfig, 'sectionThemes'>, target: ThemeSectionTarget, reader?: PackageReader) {
  const id = site.sectionThemes?.[target]
  if (!id) return
  const bundled = sectionThemeTargets[target].find(theme => theme.id === id)
  if (bundled) return bundled
  return reader ? sectionPalette(await loadPackageFrom(id, reader), target, reader) : loadSectionPalette(id, target)
}

/** A failed optional palette cannot take down its containing page or shell. */
export async function resolveSectionThemeForRender(site: Pick<SiteConfig, 'sectionThemes'>, target: ThemeSectionTarget) {
  try {
    return await resolveAvailableSectionTheme(site, target)
  } catch {
    recordThemeRuntimeFailure(target)
    return undefined
  }
}

/** The configured assignments, checked through the same resolver as the section renderers. */
export async function sectionThemeHealth(reader: PackageReader): Promise<SectionThemeStatus[]> {
  const site = await getSiteConfigFrom(reader, true)
  return Promise.all(themeSectionTargets.map(async (target): Promise<SectionThemeStatus> => {
    const id = site.sectionThemes?.[target]
    if (!id) return { target, state: 'inherited' }
    try {
      const theme = await resolveAvailableSectionTheme(site, target, reader)
      return theme ? { target, state: 'available', id, name: theme.name, version: theme.version } : { target, state: 'fallback', id }
    } catch {
      return { target, state: 'unavailable', id }
    }
  }))
}

export async function getSectionThemeCatalog() {
  const catalog = { ...sectionThemeTargets }
  for (const id of (await readIndex()).ids) {
    const pkg = await loadPackageFrom(id)
    const target = pkg?.manifest.design?.sectionTarget
    const palette = target && await sectionPalette(pkg, target)
    if (target && palette) catalog[target] = [...catalog[target], palette]
  }
  return catalog
}

export async function unavailableSectionThemeCount(reader: PackageReader) {
  const site = await getSiteConfigFrom(reader, true)
  let count = 0
  for (const target of themeSectionTargets) {
    if (site.sectionThemes?.[target] && !await resolveAvailableSectionTheme(site, target, reader)) count++
  }
  return count
}

export async function usesPackagedSectionTheme(site: Pick<SiteConfig, 'themeId' | 'themes'>, reader: PackageReader) {
  const ids = new Set([site.themeId, ...site.themes.flatMap(theme => [theme.id, theme.extends])])
  for (const id of ids) {
    if (await isPackagedSectionThemeId(id, reader)) return true
  }
  return false
}
