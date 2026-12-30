import { MEGA_SECTIONS } from '@/modules/navigation/domain/megamenu'
import { filterMenu, localizeMenu, type PublicMenuLink } from '../config/menus'
import type { SiteConfig } from '../config/types'
import { siteLinkDisabled } from '../config/visibility'

/** Older documents have no menuSource. New blocks opt into the shared navigation. */
export const menuFields = {
  menuSource: { enum: ['legacy', 'navigation', 'footer', 'pages', 'section'] },
  menuSection: { enum: MEGA_SECTIONS },
  menuBrand: { enum: ['site', 'hidden'] },
  menuLayout: { enum: ['row', 'column'] },
  menuSkin: { enum: ['plain', 'pills', 'underline'] },
  menuCollapse: { enum: ['mobile', 'tablet', 'always', 'never'] },
  menuPages: { enum: ['off', 'on'] },
  menuRoot: { max: 2100 },
  menuTitle: { max: 90 }, menuTitleEn: { max: 90 },
} as const

export const menuKeys = Object.keys(menuFields)
export const menuSection = (value: string) => MEGA_SECTIONS.find(section => section === value) ?? 'home'
export const menuNeedsPages = (props: Record<string, string>) => !props.menuSource || props.menuSource === 'legacy' ||
  props.menuSource === 'pages' || (props.menuSource !== 'section' && !props.menuRoot && props.menuPages === 'on')

export function menuLinks(site: Pick<SiteConfig, 'navigation' | 'footer'>, source: string,
  runtime: Parameters<typeof siteLinkDisabled>[1], locale: string) {
  if (source !== 'navigation' && source !== 'footer') return []
  return localizeMenu(filterMenu(site[source], link => !siteLinkDisabled(link.href, runtime)), locale)
}

export const menuKey = (link: PublicMenuLink) => link.id ? 'id:' + link.id : 'href:' + link.href

/** A missing or ambiguous group must not silently reveal a different menu. */
export function menuSelection(links: PublicMenuLink[], root: string, pages: PublicMenuLink[]) {
  if (root) {
    const matches = links.filter(link => menuKey(link) === root)
    return matches.length === 1 ? matches[0].children ?? [] : []
  }
  const seen = new Set(links.map(link => link.href))
  return [...links, ...pages.filter(link => !seen.has(link.href))]
}
