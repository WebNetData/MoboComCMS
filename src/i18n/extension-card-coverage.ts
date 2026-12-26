import type { TranslationLocale } from './publication-languages'
import type { ExtensionManifest } from '@/platform/extensions/contracts'

/** Counts manifest-owned labels actually rendered on the built-in extension card. */
export function extensionCardCoverage(manifest: ExtensionManifest, locales: readonly TranslationLocale[]) {
  const entries = [
    [manifest.name, manifest.nameEn],
    [manifest.description, manifest.descriptionEn],
    ...(manifest.adminNavigation ?? []).map(item => [item.label, item.labelEn]),
    ...(manifest.settings ?? []).flatMap(setting => {
      if (setting.key === 'languages' && (manifest.id === 'google-translate' || manifest.id === 'publication-languages')) return []
      return [[setting.label, setting.labelEn], [setting.description, setting.descriptionEn]]
    }),
  ].filter(([source]) => source?.trim())
  const english = entries.filter(([, translation]) => translation?.trim()).length
  return { total: entries.length, live: Object.fromEntries(locales.map(locale => [locale, locale === 'en' ? english : 0])) }
}
