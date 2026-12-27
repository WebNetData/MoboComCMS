import type { TranslationLocale } from './publication-languages'
import type { ExtensionManifest } from '@/platform/extensions/contracts'
import { dictionaries } from './dictionaries'
import usages from './extension-dictionary-usage.generated.json'

type LocalizedEntry = readonly [source?: string, english?: string]

function manifestTextCoverage(entries: readonly LocalizedEntry[], locales: readonly TranslationLocale[]) {
  const source = entries.filter(([text]) => text?.trim())
  const english = source.filter(([, translation]) => translation?.trim()).length
  return { total: source.length, live: Object.fromEntries(locales.map(locale => [locale, locale === 'en' ? english : 0])) }
}

/** Counts manifest-owned labels actually rendered on the built-in extension card. */
export function extensionCardCoverage(manifest: ExtensionManifest, locales: readonly TranslationLocale[]) {
  return manifestTextCoverage([
    [manifest.name, manifest.nameEn],
    [manifest.description, manifest.descriptionEn],
    ...(manifest.adminNavigation ?? []).map(item => [item.label, item.labelEn] as const),
    ...(manifest.settings ?? []).flatMap(setting => {
      if (setting.key === 'languages' && (manifest.id === 'google-translate' || manifest.id === 'publication-languages')) return []
      return [[setting.label, setting.labelEn] as const, [setting.description, setting.descriptionEn] as const]
    }),
  ], locales)
}

/** Count the section title and its actual navigation entries, without English fallbacks. */
export function extensionAdminMenuCoverage(manifest: ExtensionManifest, locales: readonly TranslationLocale[]) {
  const menu = manifest.adminMenu
  if (!menu) return null
  return manifestTextCoverage([
    [menu.title || manifest.name, menu.title ? menu.titleEn : manifest.nameEn],
    ...menu.items.map(item => [item.label, item.labelEn] as const),
  ], locales)
}

export function extensionDictionaryCoverage(owner: string, locales: readonly TranslationLocale[]) {
  const catalog: Partial<Record<string, Record<string, string>>> = dictionaries
  const registered: Record<string, { keys: string[]; total: number; en: number }> = usages
  return (['public', 'admin', 'interface'] as const).map(surface => {
    const usage = registered[`${owner}:${surface}`]
    const keys = usage?.keys.filter(key => catalog.fa?.[key]?.trim()) ?? []
    return { surface, snapshot: {
      total: keys.length + (usage?.total ?? 0),
      live: Object.fromEntries(locales.map(locale => [locale, keys.filter(key => catalog[locale]?.[key]?.trim()).length +
        (locale === 'en' ? usage?.en ?? 0 : 0)])),
    } }
  })
}
