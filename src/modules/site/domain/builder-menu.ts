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
  menuPanels: { max: 26000 },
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

export type MenuPanel = { target: string; templateId: string; width: 'mega' | 'dropdown'; after?: true }
export const MENU_PANEL_LIMIT = 10

/** Targets are opaque references. Never render an authored target as a link. */
export function menuPanels(props: Record<string, string>): MenuPanel[] {
  if (!props.menuPanels || !['navigation', 'footer'].includes(props.menuSource)) return []
  let rows: unknown
  try { rows = JSON.parse(props.menuPanels) } catch { return [] }
  if (!Array.isArray(rows) || rows.length > MENU_PANEL_LIMIT) return []
  const result: MenuPanel[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const { target, templateId, width } = row
    if (typeof target !== 'string' || !/^(?:id:[\w-]{1,80}|href:[^\s<>]{1,2048})$/.test(target) ||
      typeof templateId !== 'string' || !/^[\w-]{1,80}$/.test(templateId)) continue
    if (result.some(panel => panel.target === target)) return []
    result.push({ target, templateId, width: width === 'dropdown' ? 'dropdown' : 'mega',
      ...(row.after === true ? { after: true } : {}) })
  }
  return result
}

/** Only unique, currently visible branches can own a panel. */
export function panelTargets(links: PublicMenuLink[]) {
  const seen = new Map<string, PublicMenuLink | null>()
  for (const link of links) {
    const key = menuKey(link)
    seen.set(key, seen.has(key) ? null : link)
  }
  return [...seen.values()].filter((item): item is PublicMenuLink => !!item)
}

/** A missing or ambiguous group must not silently reveal a different menu. */
export function menuSelection(links: PublicMenuLink[], root: string, pages: PublicMenuLink[]) {
  if (root) {
    const matches = links.filter(link => menuKey(link) === root)
    return matches.length === 1 ? matches[0].children ?? [] : []
  }
  const seen = new Set(links.map(link => link.href))
  return [...links, ...pages.filter(link => !seen.has(link.href))]
}
