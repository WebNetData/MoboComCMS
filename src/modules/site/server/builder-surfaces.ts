import { profileSources } from '@/modules/celebrities/server/visibility'
import type { Prisma } from '@prisma/client'
import { closedSectionPlugins } from './maintenance'
import { db } from '@/platform/database/prisma'
import { containsLiteral } from '@/shared/text/search'
import { listThemeTemplates, type ResolvedTemplate } from './theme-templates'
import { getBuilderDoc } from './builder'
import { isModuleEnabled } from '@/extensions/server/modules'
import { pickTemplate } from '../domain/theme-templates'
import { templateRenderTime } from './theme-index'
import { BROWSE_PAGES, HISTORY_SECTIONS, type HistorySurface, isBrowseSurface, isPersonalSurface, isPublicDetailSurface, isStudioSurface, type PersonalSurface, type ProfileSurface, type PublicDetailSurface, type BrowseSurface, hasDashboardContent, type BuilderSurface } from '../domain/builder-surfaces'
import { studioSources } from '@/modules/studios/server/visibility'
import type { BuilderPreview } from './builder-preview'
import { getBuilderMediaExamples, getBuilderMediaExample } from '@/modules/media/server/queries'

export function browseDesign(surface: BrowseSurface, title: string, preview?: BuilderPreview, url: string = BROWSE_PAGES[surface].href, entryId = 0) {
  return { surface, entryId, preview, values: { title, url } }
}

export async function resolveSurfaceTemplate(surface: BuilderSurface, entryId: number, preview?: BuilderPreview): Promise<ResolvedTemplate | null> {
  if (!await isModuleEnabled('page-builder')) return null
  const templates = (await listThemeTemplates()).filter(meta => meta.type === 'surface' && meta.surface === surface)
  const meta = preview?.template?.type === 'surface' ? templates.find(t => t.id === preview.template!.id) : pickTemplate(templates, 'surface', { route: 'surface', surface, entryId }, templateRenderTime())
  if (!meta) return null
  const doc = preview?.template?.id === meta.id ? preview.template.doc : await getBuilderDoc(meta.id)
  if (preview?.template?.id === meta.id) return doc ? { meta, doc } : null
  if (doc && (surface !== 'dashboard' || hasDashboardContent(doc))) return { meta, doc }
  // An unavailable exact-entry design should not erase a valid general design.
  if (!entryId || !meta.conditions.some(rule => rule.mode === 'include' && rule.target === 'entry:' + entryId)) return null
  const fallback = pickTemplate(templates.filter(t => t.id !== meta.id && t.conditions.some(rule =>
    rule.mode === 'include' && rule.target === 'all')), 'surface', { route: 'surface', surface, entryId }, templateRenderTime())
  if (!fallback) return null
  const general = await getBuilderDoc(fallback.id)
  return general ? { meta: fallback, doc: general } : null
}

export async function historyDesignAvailable(surface: HistorySurface, reader?: Prisma.TransactionClient) {
  const section = HISTORY_SECTIONS[surface]
  return await isModuleEnabled(section, reader) && !(await closedSectionPlugins(reader)).has(section)
}

export async function publicProfilesAvailable(reader?: Prisma.TransactionClient) {
  return await isModuleEnabled('community', reader) && !(await closedSectionPlugins(reader)).has('community')
}

export async function businessDesignAvailable(reader?: Prisma.TransactionClient) {
  const [closed, businesses, reviews] = await Promise.all([
    closedSectionPlugins(reader), isModuleEnabled('businesses', reader), isModuleEnabled('reviews', reader),
  ])
  return businesses && reviews && !closed.has('businesses') && !closed.has('reviews')
}

export async function promptDesignAvailable(reader?: Prisma.TransactionClient) {
  return await isModuleEnabled('prompt-master', reader) && !(await closedSectionPlugins(reader)).has('prompt-master')
}

export async function publicDetailSamples(surface: PublicDetailSurface, filter: { ids?: number[]; exclude?: number[]; query?: string; limit: number }) {
  if (surface === 'community-post') {
    if (!await publicProfilesAvailable()) return []
    const { publicPostSamples } = await import('@/modules/community/server/community')
    return publicPostSamples(filter)
  }
  if (surface === 'prompt-template') {
    if (!await promptDesignAvailable()) return []
    const { publicPromptSamples } = await import('@/modules/prompts/server/prompts')
    return publicPromptSamples(filter)
  }
  return profileSamples(surface, filter)
}

export async function profileSamples(surface: ProfileSurface, filter: { ids?: number[]; exclude?: number[]; query?: string; limit: number }) {
  if (surface === 'business-profile') {
    if (!await businessDesignAvailable()) return []
    const { publicBusinessSamples } = await import('@/modules/businesses/server/businesses')
    return publicBusinessSamples(filter)
  }
  if (surface === 'member-profile') {
    if (!await publicProfilesAvailable()) return []
    const { publicMemberSamples } = await import('@/modules/identity/server/public-handles')
    return publicMemberSamples(db, filter)
  }
  if (isStudioSurface(surface)) {
    const catalogs = await studioSources(surface === 'studio-reviews')
    if (!catalogs.games && !catalogs.software) return []
    const { publicStudioSamples } = await import('@/modules/studios/server/queries')
    return publicStudioSamples({ ...filter, ...catalogs })
  }
  const sources = await profileSources()
  if (!sources.cinema && !sources.music) return []
  const { publicCelebritySamples } = await import('@/modules/celebrities/server/celebrities')
  return publicCelebritySamples({ ...filter, ...sources })
}

const SOURCE: Record<Exclude<BuilderSurface, PersonalSurface | 'content-page' | PublicDetailSurface | BrowseSurface>, string> = { movie: 'cinema-movies', series: 'cinema-series', track: 'music-new', album: 'music-albums', game: 'games-new', software: 'software-new' }
export async function surfaceExamples(surface: BuilderSurface, ids?: number[], exclude?: number[], query?: string) {
  if (isBrowseSurface(surface) || isPersonalSurface(surface)) return []
  if (isPublicDetailSurface(surface)) return publicDetailSamples(surface, { ids, exclude, query, limit: ids ? Math.min(ids.length, 40) : 40 })
  const search = { contains: containsLiteral(query ?? ''), mode: 'insensitive' as const }
  if (surface === 'content-page') return db.page.findMany({
    where: { status: 'PUBLISHED', id: { ...(ids && { in: ids }), notIn: exclude ?? [] },
      ...(query && { OR: [{ title: search }, { slug: search }] }) },
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    select: { id: true, slug: true, title: true },
    take: ids ? Math.min(ids.length, 200) : 40,
  })
  return getBuilderMediaExamples(SOURCE[surface], ids, exclude, query)
}

export async function exactSurfaceExample(surface: BuilderSurface, id: number) {
  if (surface === 'content-page' || isPublicDetailSurface(surface)) return (await surfaceExamples(surface, [id]))[0] ?? null
  return isBrowseSurface(surface) || isPersonalSurface(surface) ? null : getBuilderMediaExample(SOURCE[surface], id)
}
