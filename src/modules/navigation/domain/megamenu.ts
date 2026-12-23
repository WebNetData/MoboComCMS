/**
 * Section menus: every broad section (shop, journal, music, cinema, games,
 * software, forum) shows its own menu bar inside the section — its main
 * categories, each with a mega panel of sub-categories — plus editor-controlled
 * quick links and a promo card. The site's main menu stays simple.
 * Pure types and validation — data sources live in ../server.
 */

import type { MenuTranslationMarks, SiteLink } from '@/modules/site/config/types'
import { validateMenu } from '@/modules/site/config/validation'
import { validMenuTranslationMarks } from '@/modules/site/config/menu-translation-marks'
import { isTranslationLocale, type TranslationLocale } from '@/i18n/publication-languages'
export const MEGA_SECTIONS = ['home', 'shop', 'blog', 'music', 'cinema', 'games', 'software', 'forum', 'celebrities', 'businesses', 'prompts'] as const
export type MegaSection = typeof MEGA_SECTIONS[number]

/** Landing page of each section (the bar's home link). */
export const SECTION_ROOT: Record<MegaSection, string> = {
  shop: '/products', blog: '/blog', music: '/music', cinema: '/cinema', games: '/games', software: '/software', forum: '/forum',
  prompts: '/prompts', home: '/', celebrities: '/celebrities', businesses: '/businesses',
}

export const SECTION_LABEL: Record<MegaSection, string> = {
  shop: 'فروشگاه', blog: 'مجله', music: 'موزیک', cinema: 'فیلم و سریال', games: 'بازی', software: 'نرم‌افزار', forum: 'تالار گفتمان',
  prompts: 'پرامپت مستر', home: 'خانه', celebrities: 'هنرمندان', businesses: 'کسب‌وکارها',
}

export const SECTION_ICON: Record<MegaSection, string> = { prompts: 'sparkles', home: 'home', shop: 'bag', blog: 'book', music: 'music', cinema: 'film', games: 'gamepad', software: 'file', forum: 'chat', celebrities: 'users', businesses: 'globe' }

export type MegaLink = { label: string; href: string; count?: number; hint?: string; icon?: string; enabled?: boolean; children?: MegaLink[]; categoryKey?: string }
export type MegaColumn = { title: string; href?: string; icon?: string; links: MegaLink[]; categoryKey?: string }
export type MegaFeature = { title: string; href: string; image: string; kicker?: string }
export type MegaPromo = { title: string; text: string; href: string; image: string; cta: string }

export type MenuNodeOverride = {
  label?: string
  icon?: string
  hidden?: boolean
  localizedLabels?: Partial<Record<TranslationLocale, string>>
  translationMarks?: MenuTranslationMarks
}

export type SectionMenuConfig = {
  enabled: boolean
  /** Category columns to show (the rest are reachable from “all categories”). */
  columns: number
  linksPerColumn: number
  /** Featured items with artwork (0 hides the strip). */
  features: number
  /** Editor links shown as the “quick links” rail, before the automatic ones. */
  links: MegaLink[]
  /** Hide the automatic quick links (newest, popular, …). */
  hideAutoLinks: boolean
  promo: MegaPromo & { enabled: boolean }
  /** Bar entries (category keys) the editor hid. */
  hiddenItems: string[]
  /** Editor order of bar entries (keys); unknown/new entries follow in their natural order. */
  itemOrder: string[]
  /** Entries shown in the bar before «بیشتر» (0 = as many as fit). */
  maxItems: number
  showSearch: boolean
  showQuick: boolean
  customItems: SiteLink[]
  nodeOverrides: Record<string, MenuNodeOverride>
  showHome: boolean
  homeIcon?: string | null
  homeLabel?: string
}

export type MegaMenuConfig = { enabled: boolean; sections: Record<MegaSection, SectionMenuConfig> }

export class MegaMenuError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}

const EMPTY_PROMO = { enabled: false, title: '', text: '', href: '', image: '', cta: '' }

export function defaultSectionConfig(): SectionMenuConfig {
  return { enabled: true, columns: 4, linksPerColumn: 8, features: 2, links: [], hideAutoLinks: false, promo: { ...EMPTY_PROMO }, hiddenItems: [], itemOrder: [], maxItems: 0, showSearch: true, showQuick: true, customItems: [], nodeOverrides: {}, showHome: true }
}

export function defaultMegaConfig(): MegaMenuConfig {
  return { enabled: true, sections: Object.fromEntries(MEGA_SECTIONS.map((section) => [section, defaultSectionConfig()])) as Record<MegaSection, SectionMenuConfig> }
}

const text = (value: unknown, max: number) => String(value ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
const int = (value: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(value))
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback
}

/** Site-relative paths or absolute https URLs only (no javascript:, data:, protocol-relative). */
export function safeHref(value: unknown): string {
  const href = String(value ?? '').trim().slice(0, 300)
  if (/^\/(?!\/)[^\s<>"'`\\]*$/.test(href)) return href
  if (/^https:\/\/[^\s<>"'`\\]+$/i.test(href)) return href
  return ''
}

/** Uploaded media paths or https images. */
export function safeImage(value: unknown): string {
  const src = String(value ?? '').trim().slice(0, 400)
  if (/^\/(?!\/)[^\s<>"'`\\]*$/.test(src) || /^https:\/\/[^\s<>"'`\\]+$/i.test(src)) return src
  return ''
}

function normalizeLinks(value: unknown, fallback: MegaLink[]): MegaLink[] {
  if (!Array.isArray(value)) return fallback
  const links: MegaLink[] = []
  for (const raw of value.slice(0, 12)) {
    const row = (raw || {}) as Record<string, unknown>
    const label = text(row.label, 60)
    const href = safeHref(row.href)
    if (!label && !href) continue
    if (!label || !href) throw new MegaMenuError(`لینک «${label || href}» باید هم عنوان و هم نشانی معتبر (شروع با / یا https://) داشته باشد`)
    if (row.enabled !== undefined && typeof row.enabled !== 'boolean') throw new MegaMenuError('وضعیت نمایش لینک معتبر نیست')
    links.push({ label, href, ...(row.icon !== undefined ? { icon: text(row.icon, 40) } : {}), ...(typeof row.enabled === 'boolean' ? { enabled: row.enabled } : {}) })
  }
  return links
}

const keys = (value: unknown) => (Array.isArray(value) ? [...new Set(value.map((key) => String(key ?? '').trim().slice(0, 80)).filter(Boolean))].slice(0, 1000) : [])

function normalizeOverrides(value: unknown): SectionMenuConfig['nodeOverrides'] {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length > 1000) throw new MegaMenuError('تنظیمات آیتم‌ها معتبر نیست')
  return Object.fromEntries(Object.entries(value).map(([key, raw]): [string, MenuNodeOverride] => {
    if (!key || key.length > 80 || /[\u0000-\u001f<>]/.test(key) || ['__proto__', 'constructor', 'prototype'].includes(key) || !raw || typeof raw !== 'object' || Array.isArray(raw)) throw new MegaMenuError('آیتم منو معتبر نیست')
    const row = raw as Record<string, unknown>
    const labels = row.localizedLabels
    if (labels !== undefined && (!labels || typeof labels !== 'object' || Array.isArray(labels) ||
      !Object.entries(labels).every(([locale, label]) => isTranslationLocale(locale) && typeof label === 'string' &&
        label.trim().length > 0 && label.length <= 120 && !/[<>\u0000-\u001f\u007f]/u.test(label)))) {
      throw new MegaMenuError('ترجمهٔ عنوان دسته در منو معتبر نیست')
    }
    if ((labels !== undefined || row.translationMarks !== undefined) && (!/^c[1-9]\d*$/.test(key) ||
      !validMenuTranslationMarks(row.translationMarks) || (row.translationMarks as MenuTranslationMarks | undefined)?.description !== undefined)) {
      throw new MegaMenuError('اطلاعات ترجمهٔ دسته در منو معتبر نیست')
    }
    return [key, {
      ...(typeof row.label === 'string' && row.label.trim() ? { label: text(row.label, 120) } : {}),
      ...(typeof row.icon === 'string' ? { icon: text(row.icon, 40) } : {}),
      ...(typeof row.hidden === 'boolean' ? { hidden: row.hidden } : {}),
      ...(labels ? { localizedLabels: labels as MenuNodeOverride['localizedLabels'] } : {}),
      ...(row.translationMarks ? { translationMarks: row.translationMarks as MenuTranslationMarks } : {}),
    }]
  }))
}

/** Applies the editor's order and hidden list to a section's bar entries. */
export function arrangeItems<T extends { key: string }>(items: T[], cfg: Pick<SectionMenuConfig, 'hiddenItems' | 'itemOrder'>): T[] {
  const rank = new Map((cfg.itemOrder || []).map((key, index) => [key, index]))
  const hidden = new Set(cfg.hiddenItems || [])
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => (rank.get(a.item.key) ?? 1000 + a.index) - (rank.get(b.item.key) ?? 1000 + b.index))
    .map(({ item }) => item)
    .filter((item) => !hidden.has(item.key))
}

export function normalizeSectionConfig(input: unknown, previous: SectionMenuConfig = defaultSectionConfig()): SectionMenuConfig {
  const row = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const promoIn = (row.promo && typeof row.promo === 'object' ? row.promo : {}) as Record<string, unknown>
  const promo = row.promo === undefined ? previous.promo : {
    enabled: promoIn.enabled === true,
    title: text(promoIn.title, 80), text: text(promoIn.text, 160), cta: text(promoIn.cta, 30),
    href: safeHref(promoIn.href), image: safeImage(promoIn.image),
  }
  if (promo.enabled && (!promo.title || !promo.href)) throw new MegaMenuError('بنر تبلیغاتی به عنوان و نشانی معتبر نیاز دارد')
  if (row.customItems !== undefined && !validateMenu(row.customItems)) throw new MegaMenuError('درخت منو، تعداد، عمق یا نشانی لینک‌ها معتبر نیست')
  return {
    enabled: typeof row.enabled === 'boolean' ? row.enabled : previous.enabled,
    columns: row.columns === undefined ? previous.columns : int(row.columns, 1, 6, 4),
    linksPerColumn: row.linksPerColumn === undefined ? previous.linksPerColumn : int(row.linksPerColumn, 3, 15, 8),
    features: row.features === undefined ? previous.features : int(row.features, 0, 3, 2),
    links: normalizeLinks(row.links, previous.links),
    hideAutoLinks: typeof row.hideAutoLinks === 'boolean' ? row.hideAutoLinks : previous.hideAutoLinks,
    promo,
    hiddenItems: row.hiddenItems === undefined ? previous.hiddenItems ?? [] : keys(row.hiddenItems),
    itemOrder: row.itemOrder === undefined ? previous.itemOrder ?? [] : keys(row.itemOrder),
    maxItems: row.maxItems === undefined ? previous.maxItems ?? 0 : int(row.maxItems, 0, 20, 0),
    showSearch: typeof row.showSearch === 'boolean' ? row.showSearch : previous.showSearch ?? true,
    showQuick: typeof row.showQuick === 'boolean' ? row.showQuick : previous.showQuick ?? true,
    customItems: row.customItems === undefined ? previous.customItems ?? [] : row.customItems as SiteLink[],
    nodeOverrides: row.nodeOverrides === undefined ? previous.nodeOverrides ?? {} : normalizeOverrides(row.nodeOverrides),
    showHome: typeof row.showHome === 'boolean' ? row.showHome : previous.showHome ?? true,
    homeIcon: row.homeIcon === null ? undefined : row.homeIcon === undefined ? previous.homeIcon : text(row.homeIcon, 40),
    homeLabel: row.homeLabel === undefined ? previous.homeLabel : text(row.homeLabel, 120),
  }
}

export function normalizeMegaConfig(input: unknown, previous: MegaMenuConfig = defaultMegaConfig()): MegaMenuConfig {
  const row = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const sections = (row.sections && typeof row.sections === 'object' ? row.sections : {}) as Record<string, unknown>
  return {
    enabled: typeof row.enabled === 'boolean' ? row.enabled : previous.enabled,
    sections: Object.fromEntries(MEGA_SECTIONS.map((section) => [section, sections[section] === undefined
      ? previous.sections[section] || defaultSectionConfig()
      : normalizeSectionConfig(sections[section], previous.sections[section])])) as Record<MegaSection, SectionMenuConfig>,
  }
}

/**
 * Turns a category forest into panel columns: every root with children is a
 * column of its children; childless roots are gathered into one leading column.
 */
export function treeColumns<T extends { id: number; parentId: number | null; label: string; href: string; count?: number; icon?: string }>(
  nodes: T[], options: { columns: number; perColumn: number; looseTitle: string; withCategoryKeys?: boolean },
): MegaColumn[] {
  const byParent = new Map<number | null, T[]>()
  const ids = new Set(nodes.map((node) => node.id))
  for (const node of nodes) {
    const parent = node.parentId !== null && ids.has(node.parentId) ? node.parentId : null
    byParent.set(parent, [...(byParent.get(parent) || []), node])
  }
  const link = (node: T, seen = new Set<number>()): MegaLink => {
    const visited = new Set([...seen, node.id])
    const children = (byParent.get(node.id) || []).filter(child => !visited.has(child.id)).map(child => link(child, visited))
    return { label: node.label, href: node.href, ...(options.withCategoryKeys ? { categoryKey: `c${node.id}` } : {}), ...(node.icon !== undefined ? { icon: node.icon } : {}), ...(node.count !== undefined ? { count: node.count } : {}), ...(children.length ? { children } : {}) }
  }
  const roots = byParent.get(null) || []
  const loose = roots.filter((root) => !(byParent.get(root.id) || []).length)
  const branches = roots.filter((root) => (byParent.get(root.id) || []).length)
  const columns: MegaColumn[] = []
  if (loose.length) columns.push({ title: options.looseTitle, links: loose.slice(0, options.perColumn).map(node => link(node)) })
  for (const root of branches) columns.push({ title: root.label, href: root.href, icon: root.icon, ...(options.withCategoryKeys ? { categoryKey: `c${root.id}` } : {}), links: (byParent.get(root.id) || []).slice(0, options.perColumn).map(node => link(node)) })
  return columns.slice(0, options.columns)
}

/** Facet values ("Action, RPG") → counted list, most common first. */
export function facetCounts(values: string[], limit: number): { name: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const value of values) {
    for (const part of value.split(/[,،|/]/).map((item) => item.trim()).filter(Boolean)) counts.set(part, (counts.get(part) || 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fa')).slice(0, limit).map(([name, count]) => ({ name, count }))
}

// ------------------------------------------------------------------ section menu bar

/** One top-level entry of a section's own menu bar, with its dropdown panel. */
export type SectionBarItem = { key: string; label: string; href: string; icon?: string; columns: MegaColumn[]; features: MegaFeature[] }
export type MenuCategory = { key: string; parentKey: string | null; label: string; labelEn?: string; href: string; icon?: string; inMenu: boolean; available?: boolean }

export type SectionBar = {
  section: MegaSection
  title: string
  home: string
  showHome?: boolean
  homeIcon?: string
  homeLabel?: string
  items: SectionBarItem[]
  /** Plain links after the category items (newest, most downloaded, …). */
  quick: MegaLink[]
  /** «بیشتر» takes over after this many entries (0 = as many as fit). */
  maxItems: number
  /** Every entry in editor order, hidden ones included (admin list). */
  catalog: { key: string; label: string; hidden: boolean }[]
  categoryCatalog?: MenuCategory[]
  quickCatalog?: { key: string; label: string; href: string; icon?: string }[]
  promo: MegaPromo | null
  search: { action: string; placeholder: string; param: string; categories: { value: string; label: string }[] } | null
}

/**
 * Dropdown columns for one top-level category: its children become columns
 * of their own children; childless children are gathered in a leading column.
 */
export function subtreeColumns<T extends { id: number; parentId: number | null; label: string; href: string; count?: number; icon?: string }>(
  nodes: T[], rootId: number, options: { columns: number; perColumn: number; looseTitle: string; withCategoryKeys?: boolean },
): MegaColumn[] {
  const inside = new Set<number>()
  for (let frontier = [rootId]; frontier.length;) {
    const next = nodes.filter((node) => node.parentId !== null && frontier.includes(node.parentId) && !inside.has(node.id))
    for (const node of next) inside.add(node.id)
    frontier = next.map((node) => node.id)
  }
  const subtree = nodes.filter((node) => inside.has(node.id)).map((node) => (node.parentId === rootId ? { ...node, parentId: null } : node))
  return treeColumns(subtree, options)
}
