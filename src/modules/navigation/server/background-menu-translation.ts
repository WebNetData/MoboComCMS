import type { Prisma } from '@prisma/client'
import { isModuleEnabled } from '@/extensions/server/modules'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { generateBackgroundCopy } from '@/modules/ai/server/generation'
import { recordRevision } from '@/modules/content/server/revisions'
import { backgroundPublicationEnabled, backgroundTranslationActor, backgroundTranslationLocales } from '@/modules/content/server/translations/background-authority'
import type { OwnsTranslationClaim } from '@/modules/content/server/translations/generation-claims'
import { glossary } from '@/modules/content/server/translations/glossary'
import { getBackgroundCategoryLinks, invalidateSectionBars, MEGA_MENU_SETTINGS_KEY, megaCustomItemKey } from '@/modules/navigation/server/megamenu'
import { invalidateSettingsCache, JsonSettingMutationError, updateJsonSetting } from '@/modules/settings/server'
import { configurationSnapshot } from '@/modules/settings/server/configuration-history'
import { siteSettingsSnapshot } from '@/modules/site/config/history'
import { getSiteConfigFrom, SITE_KEY } from '@/modules/site/config/store'
import type { SiteLink } from '@/modules/site/config/types'
import { validateMenu, validateSite } from '@/modules/site/config/validation'
import { auditSystemStrict } from '@/platform/audit/server'
import { db } from '@/platform/database/prisma'
import { categoryLabelOverride } from '../domain/category-translation'
import { normalizeMegaConfig, SECTION_ROOT, type MegaSection, type SectionMenuConfig } from '../domain/megamenu'
import {
  applyMenuTranslations, MENU_TRANSLATION_JOB, menuTranslationBasis, menuTranslationCandidates, menuTranslationScopes,
  verifiedMenuTranslations, type MenuTranslationScope, type MenuTranslationTarget,
} from '../domain/menu-translation'
import { siteMenuRevision } from './assistant-menu'
import { menuTranslationPrompt } from './menu-translation'
import { menuTranslationKey } from './menu-translation-policy'
import { publicCategoryTranslationLinks, publicTranslationLinks } from './public-menu-translation-links'

type SiteScope = 'navigation' | 'footer' | 'footerExplore' | 'footerAccount'
type Allows = (href: string) => boolean | Promise<boolean>
const isSiteScope = (scope: MenuTranslationScope): scope is SiteScope => !scope.includes(':')
const objectValue = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const containsLink = (text: string) => /(?:https?:\/\/|www\.|mailto:|tel:)/iu.test(text)
class MenuScopeChanged extends Error {}

/** Keep paths stable for the existing apply routine. Only the public projection leaves the process. */
async function publicMenuLabels(links: SiteLink[], locale: TranslationLocale, allows: Allows, section?: SectionMenuConfig): Promise<SiteLink[]> {
  return Promise.all(links.map(async link => {
    if (link.enabled === false || !await allows(link.href)) return { ...link, enabled: false }
    const customKey = section && link.id ? megaCustomItemKey(link.id) : null
    const override = customKey ? section?.nodeOverrides[customKey] : undefined
    const legacyOverrides = section && !customKey && (section.hiddenItems.some(key => key.startsWith('custom-')) ||
      Object.keys(section.nodeOverrides).some(key => key.startsWith('custom-')))
    if (legacyOverrides || (customKey && section?.hiddenItems.includes(customKey)) || override?.hidden) return { ...link, enabled: false }
    const privateLabel = override?.label || link.label[locale]?.trim() || link.translationMarks?.label?.[locale] ||
      containsLink(link.label.fa)
    return {
      ...link, label: privateLabel ? { ...link.label, fa: '' } : link.label, description: undefined,
      ...(link.children ? { children: await publicMenuLabels(link.children, locale, allows) } : {}),
    }
  }))
}

async function manualDraftExists(reader: Prisma.TransactionClient, target: MenuTranslationTarget, links: SiteLink[]) {
  const jobs = await reader.backgroundJob.findMany({
    where: { kind: MENU_TRANSLATION_JOB, dedupeKey: { endsWith: `:${menuTranslationKey(target)}` }, status: { in: ['QUEUED', 'RUNNING', 'DONE'] } },
    select: { status: true, result: true },
  })
  if (jobs.some(job => job.status !== 'DONE')) return true
  if (!jobs.length) return false
  const candidates = await menuTranslationCandidates(links, target)
  const basis = await menuTranslationBasis(candidates)
  return jobs.some(job => {
    try {
      const result = JSON.parse(job.result)
      return result?.state === 'ready' && result.basis === basis && verifiedMenuTranslations(candidates, result.translations) !== null
    } catch { return false }
  })
}

function menuSources(reader: Prisma.TransactionClient) {
  const savedSite = async () => await reader.setting.findUnique({ where: { key: SITE_KEY }, select: { key: true } })
    ? getSiteConfigFrom(reader, true) : null
  const savedMega = async () => {
    const row = await reader.setting.findUnique({ where: { key: MEGA_MENU_SETTINGS_KEY }, select: { value: true } })
    const saved: unknown = row ? JSON.parse(row.value) : {}
    if (saved !== objectValue(saved)) throw new JsonSettingMutationError('invalid stored mega menu')
    return normalizeMegaConfig(saved)
  }
  let site: ReturnType<typeof savedSite> | undefined
  let mega: ReturnType<typeof savedMega> | undefined
  let allowed: ReturnType<typeof publicTranslationLinks> | undefined
  let categoryAllowed: ReturnType<typeof publicCategoryTranslationLinks> | undefined

  return async (target: MenuTranslationTarget) => {
    const { scope, locale } = target
    let links: SiteLink[]
    let sectionConfig: SectionMenuConfig | undefined
    if (isSiteScope(scope)) links = (await (site ??= savedSite()))?.[scope] ?? []
    else {
      const [kind, section] = scope.split(':') as ['section' | 'categories', MegaSection]
      const config = await (mega ??= savedMega())
      sectionConfig = config.sections[section]
      if (!config.enabled || !sectionConfig.enabled) return null
      const allows = await (allowed ??= publicTranslationLinks(reader))
      if (!await allows(SECTION_ROOT[section]) || !await isModuleEnabled('mega-menu', reader)) return null
      links = kind === 'categories'
        ? await getBackgroundCategoryLinks(section, config, reader, section === 'home' ? allows : await (categoryAllowed ??= publicCategoryTranslationLinks(reader)))
        : sectionConfig.customItems
    }
    if (!links.length) return null
    const labelAllowed = scope.startsWith('categories:') ? () => true : await (allowed ??= publicTranslationLinks(reader))
    const projected = await publicMenuLabels(links, locale, labelAllowed, scope.startsWith('section:') ? sectionConfig : undefined)
    const candidates = await menuTranslationCandidates(projected, target)
    if (!candidates.length || await manualDraftExists(reader, target, links)) return null
    return { links, candidates, revision: siteMenuRevision(links), basis: await menuTranslationBasis(candidates) }
  }
}

async function saveMenuLabels(target: MenuTranslationTarget, links: SiteLink[], categoryKeys: ReadonlySet<string>, actor: { id: number; email: string }, tx: Prisma.TransactionClient) {
  const { scope, locale } = target
  const key = isSiteScope(scope) ? SITE_KEY : MEGA_MENU_SETTINGS_KEY
  await updateJsonSetting(key, async stored => {
    if (isSiteScope(scope)) {
      const current = await getSiteConfigFrom(tx, true)
      const next = { ...current, [scope]: links }
      if (!validateSite(next)) throw new JsonSettingMutationError('invalid site')
      stored[scope] = links
      await recordRevision({ entityType: 'settings-site', entityId: 1, before: siteSettingsSnapshot(current), after: siteSettingsSnapshot(next), actor, client: tx, strict: true })
    } else {
      const [kind, section] = scope.split(':') as ['section' | 'categories', MegaSection]
      const current = normalizeMegaConfig(stored)
      const sections = objectValue(stored.sections)
      const previous = objectValue(sections[section])
      if (kind === 'section') {
        if (!validateMenu(links)) throw new JsonSettingMutationError('invalid section menu')
        stored.sections = { ...sections, [section]: { ...previous, customItems: links } }
      } else {
        const overrides = { ...objectValue(previous.nodeOverrides) }
        for (const link of links) {
          if (link.id && categoryKeys.has(link.id)) {
            overrides[link.id] = { ...objectValue(overrides[link.id]), ...categoryLabelOverride(current.sections[section].nodeOverrides[link.id] ?? {}, link, locale) }
          }
        }
        stored.sections = { ...sections, [section]: { ...previous, nodeOverrides: overrides } }
      }
      const next = normalizeMegaConfig(stored)
      if (kind === 'categories' && links.some(link => link.id && categoryKeys.has(link.id) &&
        next.sections[section].nodeOverrides[link.id]?.localizedLabels?.[locale] !== link.label[locale])) {
        throw new JsonSettingMutationError('category menu translation exceeds configuration limits')
      }
      await recordRevision({ entityType: 'settings-navigation', entityId: 1, before: configurationSnapshot(current), after: configurationSnapshot(next), actor, client: tx, strict: true })
    }
    await auditSystemStrict({ actor, action: 'navigation.translation.background.publish', targetType: 'setting', targetId: key, metadata: { scope, locale } }, tx)
  }, { transaction: tx })
}

export async function publishNextMenuTranslation(locale: TranslationLocale, actorId: number, ownsLease: OwnsTranslationClaim): Promise<'published' | 'idle' | 'skipped'> {
  const checkAuthority = async (reader: Prisma.TransactionClient = db) => {
    const [publish, actor, locales, ai] = await Promise.all([
      backgroundPublicationEnabled(reader), backgroundTranslationActor(reader, 'background_publish'),
      backgroundTranslationLocales(reader, 'background_publish'), isModuleEnabled('ai-assistant', reader),
    ])
    if (!publish || actor?.id !== actorId || !locales.includes(locale) || !ai || !await ownsLease(reader)) throw new MenuScopeChanged()
    return actor
  }
  try {
    await checkAuthority()
    const read = menuSources(db)
    for (const scope of menuTranslationScopes) {
      const target = { scope, locale }
      const before = await read(target)
      if (!before) continue
      const signal = AbortSignal.timeout(35_000)
      const checkSource = async (reader: Prisma.TransactionClient = db) => {
        const actor = await checkAuthority(reader)
        const fresh = await menuSources(reader)(target)
        if (!fresh || fresh.revision !== before.revision || fresh.basis !== before.basis) throw new MenuScopeChanged()
        signal.throwIfAborted()
        return { actor, ...fresh }
      }
      const ensureCurrent = async () => { await checkSource() }
      const terms = await glossary(locale)
      await ensureCurrent()
      const result = await generateBackgroundCopy(menuTranslationPrompt(locale, before.candidates, terms), signal, ensureCurrent)
      let copy: unknown
      try { copy = JSON.parse(result.text)?.translations } catch { /* Invalid output cannot be published. */ }
      const verified = verifiedMenuTranslations(before.candidates, copy)
      if (!verified || verified.some(containsLink)) throw new Error('Menu translation output invalid')

      await db.$transaction(async tx => {
        const fresh = await checkSource(tx)
        const links = await applyMenuTranslations(fresh.links, locale, fresh.candidates, verified)
        const categoryKeys = new Set(fresh.candidates.flatMap(candidate => candidate.categoryKey ? [candidate.categoryKey] : []))
        await saveMenuLabels(target, links, categoryKeys, fresh.actor, tx)
      }, { isolationLevel: 'Serializable', timeout: 15_000 })
      await invalidateSettingsCache()
      if (!isSiteScope(scope)) invalidateSectionBars()
      return 'published'
    }
    return 'idle'
  } catch (error) {
    const code = (error as { code?: string })?.code
    if (error instanceof MenuScopeChanged || code === 'P2034' || code === 'P2002' ||
      (error instanceof JsonSettingMutationError && error.message === 'setting changed concurrently')) return 'skipped'
    throw error
  }
}
