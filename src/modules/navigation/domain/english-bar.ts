import type { MegaLink, SectionBar } from './megamenu'
import { englishLabel as label } from '@/i18n/navigation-labels'

function link(row: MegaLink): MegaLink {
  return { ...row, label: label(row.label), hint: row.hint && label(row.hint), children: row.children?.map(link) }
}

export function englishBar(bar: SectionBar): SectionBar {
  return {
    ...bar, title: label(bar.title), homeLabel: bar.homeLabel && label(bar.homeLabel),
    items: bar.items.map(item => item.key.startsWith('custom-') ? item : ({
      ...item, label: label(item.label),
      columns: item.columns.map(col => ({ ...col, title: label(col.title), links: col.links.map(link) })),
      features: item.features.map(entry => ({ ...entry, title: label(entry.title), kicker: entry.kicker && label(entry.kicker) })),
    })),
    quick: bar.quick.map(link),
    promo: bar.promo && { ...bar.promo, title: label(bar.promo.title), text: label(bar.promo.text), cta: label(bar.promo.cta) },
    search: bar.search && { ...bar.search, categories: bar.search.categories.map(row => ({ ...row, label: label(row.label) })) },
  }
}
