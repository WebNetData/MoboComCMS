import { isTranslationLocale, type TranslationLocale } from '@/i18n/publication-languages'
import type { SiteLink } from '@/modules/site/config/types'
import type { MegaLink, MenuCategory, MenuNodeOverride, SectionBar, SectionMenuConfig } from './megamenu'

export function categoryMenuLink(node: MenuCategory, override?: MenuNodeOverride): SiteLink {
  return {
    id: node.key,
    href: node.href,
    label: { fa: override?.label || node.label, en: override?.label ? '' : node.labelEn || '', ...override?.localizedLabels },
    translationMarks: override?.translationMarks,
  }
}

/** Use the saved category key and avoid hidden descendants as well as hidden roots. */
export function categoryDraftLinks(nodes: MenuCategory[], config: SectionMenuConfig) {
  const byKey = new Map(nodes.map(node => [node.key, node]))
  const hidden = new Set(config.hiddenItems)
  const overrides = config.nodeOverrides
  function visible(node: MenuCategory) {
    const seen = new Set<string>()
    for (let current: MenuCategory | undefined = node; current; current = current.parentKey ? byKey.get(current.parentKey) : undefined) {
      if (seen.has(current.key) || !current.inMenu || current.available === false || hidden.has(current.key) || overrides[current.key]?.hidden) return false
      seen.add(current.key)
    }
    return true
  }
  return nodes.filter(node => /^c[1-9]\d*$/.test(node.key) && visible(node))
    .sort((a, b) => a.key.localeCompare(b.key, 'en'))
    .map(node => categoryMenuLink(node, overrides[node.key]))
}

export function categoryLabelOverride(previous: MenuNodeOverride, edited: SiteLink, locale: TranslationLocale): MenuNodeOverride {
  const localizedLabels = { ...previous.localizedLabels }
  const marks = { ...previous.translationMarks?.label }
  const label = edited.label[locale]?.trim()
  const mark = edited.translationMarks?.label?.[locale]
  if (label) localizedLabels[locale] = label
  else delete localizedLabels[locale]
  if (mark && label) marks[locale] = mark
  else delete marks[locale]
  return {
    ...previous,
    localizedLabels: Object.keys(localizedLabels).length ? localizedLabels : undefined,
    translationMarks: Object.keys(marks).length ? { label: marks } : undefined,
  }
}

/** Apply the edition only to linked category surfaces. Interface labels and custom lists keep their own owners. */
export function localizedCategoryBar(bar: SectionBar, overrides: SectionMenuConfig['nodeOverrides'], locale: string): SectionBar {
  if (!isTranslationLocale(locale)) return bar
  const english = new Map(locale === 'en' ? (bar.categoryCatalog ?? []).filter(node => node.labelEn && !overrides[node.key]?.label)
    .map(node => [node.key, node.labelEn]) : [])
  if (!english.size && !Object.values(overrides).some(entry => entry.localizedLabels?.[locale])) return bar
  const label = (key: string | undefined, fallback: string) =>
    (key && (overrides[key]?.localizedLabels?.[locale] || english.get(key))) || fallback
  const link = (row: MegaLink): MegaLink => ({
    ...row, label: label(row.categoryKey, row.label), ...(row.children ? { children: row.children.map(link) } : {}),
  })
  return {
    ...bar,
    items: bar.items.map(item => item.key.startsWith('custom-') ? item : ({
      ...item, label: label(item.key, item.label),
      columns: item.columns.map(column => ({ ...column, title: label(column.categoryKey, column.title), links: column.links.map(link) })),
    })),
  }
}
