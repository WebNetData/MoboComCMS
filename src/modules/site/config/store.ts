import { cache } from 'react'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { defaultSite } from './defaults'
import { validateSite } from './validation'
import { isStoreEnabled } from '@/modules/catalog/server/storefront'
import { compareTrustSeals, normalizeTrustSeals, projectTrustSeals, type TrustSealPreview } from './trust-seals'
import type { Snapshot } from '@/modules/content/domain/revisions'
import { hideDisabledModules } from './visibility'
import { filterSiteMenus } from './menus'
import { normalizeCompanyContact } from '../domain/company-contact'
import { getPublicExtensionRuntime } from '@/extensions/server/state'
import { withCanonicalContentLinks } from '@/modules/site/server/routes'
import { createSectionSettingsHistory, type SectionSettingsContext } from '@/modules/settings/server/section-history'
export const SITE_KEY = 'site.config.v1'
export const TRUST_SEALS_KEY = 'site.trust-seals.v1'

export async function getTrustSeals() {
  const row = await db.setting.findUnique({ where: { key: TRUST_SEALS_KEY } }).catch(() => null)
  try { return normalizeTrustSeals(row ? JSON.parse(row.value) : {}) } catch { return normalizeTrustSeals({}) }
}

const sealsHistory = () => createSectionSettingsHistory(TRUST_SEALS_KEY, 'settings-trust-seals', normalizeTrustSeals, config => ({ enabled: config.enabled, seals: config.seals.map((seal) => `${seal.kind}:${seal.enabled ? 'on' : 'off'}`) }), { action: 'trust_seals.update', targetId: TRUST_SEALS_KEY })
export const trustSealsSettingsState = () => sealsHistory().current()
export const restoreTrustSealsSettings = (...args: Parameters<ReturnType<typeof sealsHistory>['restore']>) => sealsHistory().restore(...args)

function readTrustSealsVersion(snapshot: Snapshot) {
  if (typeof snapshot.enabled !== 'boolean' || typeof snapshot.title !== 'string' || typeof snapshot.seals !== 'string') return null
  let seals: unknown
  try { seals = JSON.parse(snapshot.seals) } catch { return null }
  if (!Array.isArray(seals)) return null
  return normalizeTrustSeals({ enabled: snapshot.enabled, title: snapshot.title, seals })
}

function sealPreview(config: NonNullable<ReturnType<typeof readTrustSealsVersion>>): TrustSealPreview {
  const projection = projectTrustSeals(config)
  return { title: projection.title, seals: projection.seals.map(({ id, kind, title, image }) => ({ id, kind, title, image })) }
}

export function trustSealsVersionDetail(snapshot: Snapshot, previous: Snapshot | null) {
  const current = readTrustSealsVersion(snapshot)
  const before = previous && readTrustSealsVersion(previous)
  return {
    trustSealsPreview: current ? sealPreview(current) : null,
    trustSealsChanges: current && before ? compareTrustSeals(before, current) : null,
  }
}

export async function saveTrustSeals(input: unknown, context?: SectionSettingsContext) {
  return sealsHistory().save(input, context)
}
/** Strict mutation reads never overwrite corrupt configuration with rendering defaults. */
export async function getSiteConfigFrom(reader: Pick<Prisma.TransactionClient, 'setting'>, strict = false) {
  const row = await reader.setting.findUnique({ where: { key: SITE_KEY } })
  if (row) {
    try { const parsed: unknown = JSON.parse(row.value); if (validateSite(parsed)) return parsed } catch { /* Invalid old data falls back to the complete default document. */ }
  }
  if (row && strict) throw new Error('site configuration has invalid stored data; repair it before changing it')
  const legacy = await reader.setting.findMany({ where: { key: { in: ['brandName', 'brandTagline'] } } })
  const values = Object.fromEntries(legacy.map(r => [r.key, r.value]))
  return { ...defaultSite, brand: values.brandName || defaultSite.brand, tagline: { ...defaultSite.tagline, fa: values.brandTagline || defaultSite.tagline.fa } }
}
export const getSiteConfig = cache(() => getSiteConfigFrom(db))
export const getStrictSiteConfig = cache(() => getSiteConfigFrom(db, true))

/** Filter only public rendering; keep the editable configuration intact. Track and album links in menus and home
 * sections are given their final address here, so a visitor is not redirected. */
export const getPublicSiteConfig = cache(async () => withCanonicalContentLinks(await withRenamedSections(await readPublicSiteConfig())))

/** Menu entries carry the section names the owner set in Admin › sections. */
async function withRenamedSections<T extends Awaited<ReturnType<typeof readPublicSiteConfig>>>(site: T): Promise<T> {
  const [{ getSectionNames }, { extensionCatalog }, { withSectionMenuNames }] = await Promise.all([import('@/modules/site/server/section-names'), import('@/extensions/generated/catalog'), import('./menus')])
  const names = await getSectionNames().catch(() => ({}))
  if (!Object.keys(names).length) return site
  const sections = extensionCatalog.filter((m) => m.kind === 'module' && m.publicPaths?.length).map((m) => ({
    id: m.id, bases: (m.publicPaths || []).filter((p) => /^\/[a-z0-9/-]+$/.test(p)),
    defaults: { fa: [m.name, m.adminMenu?.title || ''].filter(Boolean), en: [m.nameEn || '', m.adminMenu?.titleEn || ''].filter(Boolean) },
  }))
  return withSectionMenuNames(site, sections, names)
}

async function readPublicSiteConfig() {
  // Menus, the announcement and home sections that lead into a switched-off module are left out of the public copy.
  const runtime = await getPublicExtensionRuntime().catch(() => ({}))
  const saved = await getSiteConfig()
  const editable = hideDisabledModules({ ...saved, footerExplore: saved.footerExplore ?? saved.navigation }, runtime)
  const shown = projectTrustSeals(await getTrustSeals())
  const trustSeals = shown.seals.length ? shown : undefined
  const contact = saved.contact ? normalizeCompanyContact(saved.contact) : undefined
  const site = { ...filterSiteMenus(editable, link => !/^\/dashboard\/api(?:[/?#]|$)/i.test(link.href)), ...(contact ? { contact: contact.mapEnabled ? contact : { ...contact, latitude: null, longitude: null } } : {}), trustSeals }
  if (await isStoreEnabled()) return site
  const isShopLink = (link: { href: string }) => /^\/products(?:[/?#]|$)/.test(link.href)
  return {
    ...filterSiteMenus(site, link => !isShopLink(link)),
    sections: site.sections.map(section => section.kind === 'products' ? { ...section, enabled: false } : section),
  }
}
