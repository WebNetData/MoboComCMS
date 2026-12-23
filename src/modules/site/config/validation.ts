import { validSiteIdentity } from '../domain/site-identity'
import type { SiteConfig, ThemeManifest } from './types'
import { themeSectionTargets, novaFrame, isSectionSpacing } from './types'
import { MENU_DEPTH, MENU_ITEMS } from './menus'
import { validCompanyContact } from '../domain/company-contact'
import { validMenuTranslationMarks } from './menu-translation-marks'

export function safeHref(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 2048 && !/[\s\\\u0000-\u001f]/.test(value) && (/^\/(?!\/)/.test(value) || /^#[\w-]*$/.test(value) || /^https:\/\//.test(value) || /^mailto:[^@]+@[^@]+$/.test(value))
}
const record = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown, max = 6000): v is string => typeof v === 'string' && v.length <= max
const localized = (v: unknown) => record(v) && text(v.fa) && text(v.en)
const link = (v: unknown) => record(v) && localized(v.label) && safeHref(v.href)
export function validateMenu(value: unknown): boolean {
  let count = 0
  const ids = new Set<string>()
  const visit = (items: unknown, depth: number): boolean => Array.isArray(items) && depth <= MENU_DEPTH && items.every(item => {
    if (++count > MENU_ITEMS || !link(item)) return false
    if (item.id !== undefined) { if (typeof item.id !== 'string' || !/^[\w-]{1,80}$/.test(item.id) || ids.has(item.id)) return false; ids.add(item.id) }
    if (item.menuDisplay !== undefined && !['dropdown', 'mega'].includes(item.menuDisplay)) return false
    if (item.menuColumns !== undefined && ![2, 3, 4].includes(item.menuColumns)) return false
    if (!validMenuTranslationMarks(item.translationMarks)) return false
    if (item.description !== undefined && (!localized(item.description) || !Object.values(item.description).every(value => text(value, 180)))) return false
    return (item.enabled === undefined || typeof item.enabled === 'boolean') && (item.icon === undefined || (text(item.icon, 40) && !/[<>\u0000-\u001f]/.test(item.icon))) && (item.children === undefined || (Array.isArray(item.children) && (!item.children.length || visit(item.children, depth + 1))))
  })
  return visit(value, 1)
}
const palette = (v: unknown) => record(v) && ['background', 'surface', 'accent', 'text', 'muted', 'border'].every(k => /^#[0-9a-fA-F]{6}$/.test((v as any)[k]))
const FONT_STACK = /^[A-Za-z0-9 ,.'"()\[\]-]*$/
export function validateFonts(v: unknown): v is { body: string; heading: string } {
  return record(v) && text(v.body, 140) && text(v.heading, 140) && FONT_STACK.test(v.body) && FONT_STACK.test(v.heading)
}
export function validateCustomCss(v: unknown): v is string {
  return typeof v === 'string' && v.length <= 50000 && !/<\s*\/?\s*(style|script)/i.test(v) && !/javascript:/i.test(v)
}
/** Defensive filter applied when injecting custom CSS into <head>. */
export function safeCustomCss(value: string): string {
  return value.replace(/<\s*\/?\s*(style|script)/gi, '')
}
export function validateTheme(v: unknown): v is ThemeManifest {
  return record(v) && /^[a-z][a-z0-9-]{1,49}$/.test(v.id) && (typeof v.extends === 'undefined' || (/^[a-z][a-z0-9-]{1,49}$/.test(v.extends) && v.extends !== v.id)) && text(v.name, 80) && !!v.name && text(v.description, 300) && text(v.version, 30) && Number.isInteger(v.radius) && v.radius >= 0 && v.radius <= 32 && palette(v.colors) && (v.lightColors === undefined || palette(v.lightColors))
}
export function validateSite(v: unknown): v is SiteConfig {
  if (record(v) && v.contact !== undefined && !validCompanyContact(v.contact)) return false
  if (!record(v) || v.version !== 1 || !text(v.brand, 60) || !v.brand.trim() || !localized(v.tagline) || !localized(v.copyright)) return false
  if (v.identity !== undefined && !validSiteIdentity(v.identity)) return false
  if (v.logo !== undefined && v.logo !== '' && !safeHref(v.logo)) return false
  if ([v.wordmark, v.wordmarkDark].some((value) => value !== undefined && value !== '' && (typeof value !== 'string' || !safeHref(value)))) return false
  if (v.wordmarkHeight !== undefined && !(Number.isInteger(v.wordmarkHeight) && v.wordmarkHeight >= 24 && v.wordmarkHeight <= 72)) return false
  if (v.novaWidth !== undefined && (!Number.isInteger(v.novaWidth) || v.novaWidth < novaFrame.min || v.novaWidth > novaFrame.max)) return false
  if (v.sectionSpacing !== undefined && !isSectionSpacing(v.sectionSpacing)) return false
  if (v.fonts !== undefined && !validateFonts(v.fonts)) return false
  if (v.customCss !== undefined && !validateCustomCss(v.customCss)) return false
  if (v.copy !== undefined && (!record(v.copy) || Object.keys(v.copy).length > 300 || !Object.entries(v.copy).every(([key, value]) => key.length <= 300 && localized(value)))) return false
  if (Array.isArray(v.sections) && v.sections.some((s: any) => s.image !== undefined && s.image !== '' && !safeHref(s.image))) return false
  if (!record(v.announcement) || typeof v.announcement.enabled !== 'boolean' || !localized(v.announcement.text) || !link(v.announcement.link)) return false
  if (![v.navigation, v.footer].every(validateMenu)) return false
  if ([v.footerExplore, v.footerAccount].some(menu => menu !== undefined && !validateMenu(menu))) return false
  if (v.automaticPageLinks !== undefined && typeof v.automaticPageLinks !== 'boolean') return false
  if (v.sectionThemes !== undefined && (!record(v.sectionThemes) || Object.keys(v.sectionThemes).some(key => !themeSectionTargets.some(target => target === key)) || Object.values(v.sectionThemes).some(id => typeof id !== 'string' || !/^[a-z][a-z0-9-]{1,49}$/.test(id)))) return false
  if (!text(v.themeId, 50) || !Array.isArray(v.themes) || v.themes.length > 20 || !v.themes.every(validateTheme) || new Set(v.themes.map((t: ThemeManifest) => t.id)).size !== v.themes.length) return false
  if (!record(v.plugins) || Object.keys(v.plugins).length > 50 || !Object.entries(v.plugins).every(([k, enabled]) => /^[a-z][a-z0-9-]{1,60}$/.test(k) && typeof enabled === 'boolean')) return false
  if (!Array.isArray(v.sections) || v.sections.length > 30 || new Set(v.sections.map((s: any) => s?.id)).size !== v.sections.length) return false
  return v.sections.every((s: any) => record(s) && /^[a-z][a-z0-9-]{0,60}$/.test(s.id) && ['hero','features','plans','network','steps','apps','products','posts','faq','cta','form','services','showcase'].includes(s.kind) && typeof s.enabled === 'boolean' && (s.miniapp === undefined || typeof s.miniapp === 'boolean') && localized(s.eyebrow) && localized(s.title) && localized(s.description) && link(s.action) && text(s.formSlug, 80) && Array.isArray(s.items) && s.items.length <= 30 && s.items.every((i: any) => record(i) && localized(i.title) && localized(i.text) && text(i.icon, 30) && (i.href === '' || safeHref(i.href)) && (i.image === undefined || i.image === '' || safeHref(i.image))))
}
