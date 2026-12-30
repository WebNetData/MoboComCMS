import type { Prisma } from '@prisma/client'
import { closedSectionPlugins } from './maintenance'
import { db } from '@/platform/database/prisma'
import { listThemeTemplates, type ResolvedTemplate } from './theme-templates'
import { getBuilderDoc } from './builder'
import { isModuleEnabled } from '@/extensions/server/modules'
import { pickTemplate } from '../domain/theme-templates'
import { BROWSE_PAGES, isBrowseSurface, isProfileSurface, isStudioSurface, type ProfileSurface, type BrowseSurface, hasDashboardContent, type BuilderSurface } from '../domain/builder-surfaces'
import { studioSources } from '@/modules/studios/server/visibility'
import type { BuilderPreview } from './builder-preview'
import { getBuilderMediaExamples, getBuilderMediaExample } from '@/modules/media/server/queries'

export function browseDesign(surface: BrowseSurface, title: string, preview?: BuilderPreview, url: string = BROWSE_PAGES[surface].href, entryId = 0) {
  return { surface, entryId, preview, values: { title, url } }
}

export async function resolveSurfaceTemplate(surface: BuilderSurface, entryId: number, preview?: BuilderPreview): Promise<ResolvedTemplate | null> {
  if (!await isModuleEnabled('page-builder')) return null
  const templates = (await listThemeTemplates()).filter(meta => meta.type === 'surface' && meta.surface === surface)
  const meta = preview?.template?.type === 'surface' ? templates.find(t => t.id === preview.template!.id) : pickTemplate(templates, 'surface', { route: 'surface', surface, entryId })
  if (!meta) return null
  const doc = preview?.template?.id === meta.id ? preview.template.doc : await getBuilderDoc(meta.id)
  if (preview?.template?.id === meta.id) return doc ? { meta, doc } : null
  if (doc && (surface !== 'dashboard' || hasDashboardContent(doc))) return { meta, doc }
  // An unavailable exact-entry design should not erase a valid general design.
  if (!entryId || !meta.conditions.some(rule => rule.mode === 'include' && rule.target === 'entry:' + entryId)) return null
  const fallback = pickTemplate(templates.filter(t => t.id !== meta.id && t.conditions.some(rule =>
    rule.mode === 'include' && rule.target === 'all')), 'surface', { route: 'surface', surface, entryId })
  if (!fallback) return null
  const general = await getBuilderDoc(fallback.id)
  return general ? { meta: fallback, doc: general } : null
}

/** The joint directory has a maintenance switch but no plugin of its own. */
export async function profileSources(reader?: Prisma.TransactionClient) {
  const [closed, cinema, music] = await Promise.all([
    closedSectionPlugins(reader), isModuleEnabled('cinema', reader), isModuleEnabled('music', reader),
  ])
  return {
    cinema: cinema && !closed.has('celebrities') && !closed.has('cinema'),
    music: music && !closed.has('celebrities') && !closed.has('music'),
  }
}

export async function profileSamples(surface: ProfileSurface, filter: { ids?: number[]; exclude?: number[]; query?: string; limit: number }) {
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

const SOURCE: Record<Exclude<BuilderSurface, 'dashboard' | 'account' | 'content-page' | ProfileSurface | BrowseSurface>, string> = { movie: 'cinema-movies', series: 'cinema-series', track: 'music-new', album: 'music-albums', game: 'games-new', software: 'software-new' }
export async function surfaceExamples(surface: BuilderSurface, ids?: number[], exclude?: number[]) {
  if (isBrowseSurface(surface) || surface === 'dashboard' || surface === 'account') return []
  if (isProfileSurface(surface)) return profileSamples(surface, { ids, exclude, limit: ids ? Math.min(ids.length, 40) : 16 })
  if (surface === 'content-page') return db.page.findMany({
    where: { status: 'PUBLISHED', id: { ...(ids && { in: ids }), notIn: exclude ?? [] } },
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    select: { id: true, slug: true, title: true },
    take: ids ? Math.min(ids.length, 40) : 16,
  })
  return getBuilderMediaExamples(SOURCE[surface], ids, exclude)
}

export async function exactSurfaceExample(surface: BuilderSurface, id: number) {
  if (surface === 'content-page' || isProfileSurface(surface)) return (await surfaceExamples(surface, [id]))[0] ?? null
  return isBrowseSurface(surface) || surface === 'dashboard' || surface === 'account' ? null : getBuilderMediaExample(SOURCE[surface], id)
}
