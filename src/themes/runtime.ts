import type { SiteConfig, ThemeSectionTarget } from '@/modules/site/config/types'
import { bundledThemeCatalog, bundledThemes, isSectionThemeId } from './registry'

export function resolveSectionTheme(site: Pick<SiteConfig, 'sectionThemes'>, section: ThemeSectionTarget) {
  return bundledThemeCatalog.find(entry => entry.scope === 'section' && entry.section === section && entry.theme.id === site.sectionThemes?.[section])?.theme
}

export function resolveUnifiedTheme(site: SiteConfig) {
  if (isSectionThemeId(site.themeId)) return bundledThemes[0]
  return [...bundledThemes, ...site.themes].find(theme => theme.id === site.themeId) ?? bundledThemes[0]
}

export function resolveCodeThemeId(site: SiteConfig) {
  if (isSectionThemeId(site.themeId)) return bundledThemes[0].id
  const custom = site.themes.find(theme => theme.id === site.themeId)
  return isSectionThemeId(custom?.extends) ? bundledThemes[0].id : custom?.extends || site.themeId
}
