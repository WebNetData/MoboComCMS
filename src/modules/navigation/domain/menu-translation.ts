import { isTranslationLocale, type TranslationLocale } from '@/i18n/publication-languages'
import type { MenuTextField, SiteLink } from '@/modules/site/config/types'
import { isMenuTranslationMark, MENU_TEXT_FINGERPRINT_LENGTH } from '@/modules/site/config/menu-translation-marks'
import { MEGA_SECTIONS, type MegaSection } from './megamenu'

const siteLists = ['navigation', 'footer', 'footerExplore', 'footerAccount'] as const
export type MenuTranslationScope = typeof siteLists[number] | `section:${MegaSection}` | `categories:${MegaSection}`
export const menuTranslationScopes: readonly MenuTranslationScope[] = [
  ...siteLists, ...MEGA_SECTIONS.flatMap(section => [`section:${section}`, `categories:${section}`] as const),
]
export type MenuTranslationTarget = { scope: MenuTranslationScope; locale: TranslationLocale }
export const MENU_TRANSLATION_JOB = 'navigation.translate-draft'
const batchSize = 10
const limits = { label: 120, description: 180 }
type Candidate = { path: string; field: MenuTextField; text: string; previous?: string; categoryKey?: string }

export function menuTranslationTarget(scope: unknown, locale: unknown): MenuTranslationTarget | null {
  return isTranslationLocale(locale) && isMenuTranslationScope(scope)
    ? { scope: scope as MenuTranslationScope, locale } : null
}

export function isMenuTranslationScope(value: unknown): value is MenuTranslationScope {
  return typeof value === 'string' && menuTranslationScopes.some(scope => scope === value)
}

function* menuTextEntries(links: SiteLink[], { scope, locale }: MenuTranslationTarget, parent = ''): Generator<{
  candidate: Candidate
  mark: string | undefined
}> {
  const fields: readonly MenuTextField[] = scope === 'navigation' ? ['label', 'description'] : ['label']
  const categories = scope.startsWith('categories:')
  for (const [index, item] of links.entries()) {
    if (item.enabled === false) continue
    const path = parent + index
    for (const field of fields) {
      const text = item[field]?.fa.trim()
      if (!text || text.length > limits[field]) continue
      const previous = item[field]?.[locale]?.trim()
      yield {
        candidate: { path, field, text, ...(previous ? { previous } : {}), ...(categories ? { categoryKey: item.id } : {}) },
        mark: item.translationMarks?.[field]?.[locale],
      }
    }
    if (item.children) yield* menuTextEntries(item.children, { scope, locale }, path + '.')
  }
}

async function staleMenuText({ text, previous }: Candidate, mark: string | undefined) {
  if (!previous || !isMenuTranslationMark(mark)) return false
  const [source, translated] = await Promise.all([fingerprint(text), fingerprint(previous)])
  return source !== mark.slice(0, MENU_TEXT_FINGERPRINT_LENGTH) && translated === mark.slice(MENU_TEXT_FINGERPRINT_LENGTH)
}

export async function menuTranslationCandidates(links: SiteLink[], target: MenuTranslationTarget) {
  const candidates: Candidate[] = []
  for (const { candidate, mark } of menuTextEntries(links, target)) {
    if (!candidate.previous || await staleMenuText(candidate, mark)) candidates.push(candidate)
    if (candidates.length >= batchSize) break
  }
  return candidates
}

export type MenuTranslationCoverage = { current: number; missing: number; stale: number }

export async function menuTranslationCoverage(links: SiteLink[], target: MenuTranslationTarget): Promise<MenuTranslationCoverage> {
  const counts = { current: 0, missing: 0, stale: 0 }
  for (const { candidate, mark } of menuTextEntries(links, target)) {
    if (!candidate.previous) counts.missing++
    else if (await staleMenuText(candidate, mark)) counts.stale++
    else counts.current++
  }
  return counts
}

/** Coverage is measured in saved Persian text fields, with the same denominator for every edition. */
export async function menuCoveragePage(links: SiteLink[], scope: MenuTranslationScope, codes: readonly TranslationLocale[]) {
  const counts = []
  for (const code of codes) {
    const { current, missing, stale } = await menuTranslationCoverage(links, { scope, locale: code })
    counts.push({ code, live: current, missing, stale, unpublished: 0, incomplete: 0 })
  }
  const first = counts[0]
  return { counts, total: first ? first.live + first.missing + first.stale : 0, nextAfter: null }
}

async function digestText(text: string) {
  const bytes = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('')
}

const fingerprint = async (text: string) => (await digestText(text)).slice(0, MENU_TEXT_FINGERPRINT_LENGTH)
export const menuTranslationBasis = (candidates: Candidate[]) => digestText(JSON.stringify(candidates))

export function verifiedMenuTranslations(candidates: Candidate[], value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length !== candidates.length) return null
  const text = value.map(line => typeof line === 'string' ? line.trim() : '')
  return text.every((line, index) => line.length > 0 && line.length <= limits[candidates[index].field] && !/[<>\u0000-\u001f\u007f]/u.test(line))
    ? text : null
}

export async function applyMenuTranslations(links: SiteLink[], locale: TranslationLocale, candidates: Candidate[], translations: string[]) {
  const verified = verifiedMenuTranslations(candidates, translations)
  if (!verified || !verified.length) return links
  const patches = new Map(await Promise.all(candidates.map(async (candidate, index) => {
    const translation = verified[index]
    const [source, translated] = await Promise.all([fingerprint(candidate.text), fingerprint(translation)])
    return [candidate.path + ':' + candidate.field, { ...candidate, translation, mark: source + translated }] as const
  })))
  function patch(items: SiteLink[], parent = ''): SiteLink[] {
    return items.map((item, index) => {
      const path = parent + index
      const next = { ...item }
      for (const field of ['label', 'description'] as const) {
        const draft = patches.get(path + ':' + field)
        const old = item[field]
        if (!draft || !old || old.fa.trim() !== draft.text || (old[locale]?.trim() ?? '') !== (draft.previous ?? '')) continue
        if (draft.categoryKey && draft.categoryKey !== item.id) continue
        if (draft.previous !== undefined && !isMenuTranslationMark(item.translationMarks?.[field]?.[locale])) continue
        next[field] = { ...old, [locale]: draft.translation }
        next.translationMarks = { ...next.translationMarks, [field]: { ...next.translationMarks?.[field], [locale]: draft.mark } }
      }
      if (item.children) next.children = patch(item.children, path + '.')
      return next
    })
  }
  return patch(links)
}

export type MenuTranslationResult =
  | { state: 'ready'; basis: string; translations: string[] }
  | { state: 'idle' | 'queued' | 'running' | 'changed' | 'failed' }

export function sameMenuTranslationResult(previous: MenuTranslationResult, next: MenuTranslationResult) {
  if (previous.state !== next.state) return false
  if (previous.state !== 'ready' || next.state !== 'ready') return true
  return previous.basis === next.basis && previous.translations.length === next.translations.length &&
    previous.translations.every((text, index) => text === next.translations[index])
}

export type AutomaticMenuTranslation = 'off' | 'mine' | 'another'
