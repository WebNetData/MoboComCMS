import { isModuleEnabled } from '@/extensions/server/modules'
import { contentPath } from '@/platform/routing/aliases'
import { isStoreEnabled } from '@/modules/catalog/server/storefront'
import { parseShopQuery } from '@/modules/store/domain/store'
import { BROWSE_PAGES, COLLECTION_PATHS, FORUM_SCOPE_PATHS, isCollectionScope, MEDIA_TERM_TAXONOMIES, hasSurfaceSamples, isForumScope, isMediaTerm, isSampleScope, isPublicDetailSurface, isStudioSurface, type RecordSurface } from '../domain/builder-surfaces'
import { TAXONOMY_INFO, ancestry } from '@/modules/taxonomy/domain/taxonomy'
import { conditionsScore } from '@/modules/site/domain/theme-templates'
import { surfaceDefaultScope } from '@/modules/site/domain/page-destinations'
import { archiveSamples, detailSampleRules, type ArchiveOption } from '@/modules/site/domain/preview-samples'
import type { ThemeTemplateMeta } from '@/modules/site/domain/theme-templates'
import { singleSamples } from './single-preview-samples'
import { publicDetailSamples, surfaceExamples } from './builder-surfaces'
import { closedSectionPlugins } from './maintenance'
import { getPostCategoryOptions, getProductCategoryOptions } from './theme-templates'

export async function availableArchives(meta: ThemeTemplateMeta) {
  if (meta.type !== 'archive') return []
  const scope = surfaceDefaultScope(meta)
  const closed = await closedSectionPlugins()
  const available = async (id: string) => !closed.has(id) && await isModuleEnabled(id)
  const [blog, shop] = await Promise.all([
    scope !== 'shop' && available('journal'),
    scope !== 'blog' && available('store').then(enabled => enabled && isStoreEnabled()),
  ])
  const [posts, products] = await Promise.all([
    blog ? getPostCategoryOptions() : [], shop ? getProductCategoryOptions() : [],
  ])
  return [
    ...(blog ? archiveSamples('blog', posts, meta.conditions) : []),
    ...(shop ? archiveSamples('shop', products, meta.conditions).filter(sample =>
      !sample.slug || parseShopQuery({ category: sample.slug }).category === sample.slug) : []),
  ]
}

export async function archiveOptions(meta: ThemeTemplateMeta): Promise<ArchiveOption[]> {
  return (await availableArchives(meta)).map(({ key, section, fa, en }) => ({ key, section, fa, en }))
}

/** Use the same guest-visible set for rules, preview and validation. Explicit
 * IDs are queried separately so they remain selectable beyond the first page. */
export async function recordSamples(surface: RecordSurface, filter: {
  ids?: number[]; exclude?: number[]; query?: string
} = {}) {
  const limit = filter.ids ? Math.min(filter.ids.length, 200) : 40
  if (!isSampleScope(surface)) {
    if (surface !== 'content-page') {
      const plugin = { movie: 'cinema', series: 'cinema', track: 'music', album: 'music', game: 'games', software: 'software' }[surface]
      if (!await isModuleEnabled(plugin) || (await closedSectionPlugins()).has(plugin)) return []
    }
    return surfaceExamples(surface, filter.ids, filter.exclude, filter.query)
  }
  if (isPublicDetailSurface(surface)) return publicDetailSamples(surface, { ...filter, limit })
  const section = BROWSE_PAGES[surface].section
  if (!await isModuleEnabled(section) || (await closedSectionPlugins()).has(section)) return []

  if (surface === 'browse-software-release') {
    const { publicSoftwareReleaseSamples } = await import('@/modules/media/server/queries')
    return publicSoftwareReleaseSamples({ ...filter, limit })
  }
  if (surface === 'browse-games-franchise') {
    const { publicFranchiseSamples } = await import('@/modules/games/server/portal')
    return publicFranchiseSamples({ ...filter, limit })
  }
  if (surface === 'browse-music-playlist') {
    const { publicPlaylistSamples } = await import('@/modules/media/server/queries')
    return publicPlaylistSamples({ ...filter, limit })
  }
  if (isMediaTerm(surface)) {
    const taxonomy = MEDIA_TERM_TAXONOMIES[surface]
    const { listTerms } = await import('@/modules/taxonomy/server/taxonomy')
    const terms = await listTerms(taxonomy)
    const query = filter.query?.toLowerCase()
    return terms.filter(row => (!filter.ids || filter.ids.includes(row.id)) && !filter.exclude?.includes(row.id)
      && (!query || row.name.toLowerCase().includes(query) || row.slug.toLowerCase().includes(query)))
      .slice(0, limit).map(term => {
        // Keep all segments for both the owner preview and the public link.
        const chain = ancestry(terms, term.id)
        return { id: term.id, title: chain.map(node => node.name).join(' / '),
          slug: chain.map(node => encodeURIComponent(node.slug)).join('/') }
      })
  }
  if (surface === 'browse-forum-studio' || surface === 'browse-forum-game' || surface === 'browse-forum-software') {
    if (surface === 'browse-forum-studio') {
      const rows = await publicDetailSamples('studio', { ...filter, limit })
      return rows.map(({ id, title }) => ({ id, title, slug: String(id) }))
    }
    const source = surface === 'browse-forum-game' ? 'games' : 'software'
    if (!await isModuleEnabled(source) || (await closedSectionPlugins()).has(source)) return []
    const { getBuilderMediaExamples } = await import('@/modules/media/server/queries')
    const rows = await getBuilderMediaExamples(source + '-new', filter.ids, filter.exclude, filter.query, 'PUBLIC')
    return rows.map(({ id, title }) => ({ id, title, slug: String(id) }))
  }
  if (surface === 'browse-forum-topic') {
    const { publicForumTopicRows } = await import('@/modules/forum/server/seo-sources')
    return publicForumTopicRows(limit, filter)
  }
  if (surface === 'browse-forum-badge' || surface === 'browse-forum-group') {
    const { publicForumPageRows } = await import('@/modules/forum/server/seo-sources')
    const rows = await publicForumPageRows(surface === 'browse-forum-badge' ? 'badge' : 'group', limit, filter)
    return rows.map(({ id, name, slug }) => ({ id, title: name, slug }))
  }
  if (surface === 'browse-forum-tag') {
    const { publicForumTagRows } = await import('@/modules/forum/server/seo-sources')
    const query = filter.query?.replace(/^#/, '').toLowerCase()
    const rows = await publicForumTagRows(0, limit, { ...filter, query })
    return rows.map(({ id, name }) => ({ id, title: '#' + name, slug: name }))
  }
  const { visibleCategories } = await import('@/modules/forum/server/forum')
  const { GUEST } = await import('@/modules/forum/domain/community')
  const query = filter.query?.toLowerCase()
  return (await visibleCategories(GUEST))
    .filter(row => (!filter.ids || filter.ids.includes(row.id)) && !filter.exclude?.includes(row.id)
      && (!query || row.title.toLowerCase().includes(query) || row.slug.toLowerCase().includes(query)))
    .slice(0, limit).map(({ id, title, slug }) => ({ id, title, slug }))
}

type SampleRules = Pick<ThemeTemplateMeta, 'type' | 'surface' | 'generation' | 'conditions'>

export async function availableDetails(meta: SampleRules, { query, choice }: { query?: string; choice?: unknown } = {}) {
  let id: number | undefined
  if (choice !== undefined && choice !== '') {
    if (typeof choice !== 'string' || !/^entry:[1-9]\d{0,8}$/.test(choice)) return []
    id = Number(choice.slice(6))
  }
  if (meta.type === 'single-post' || meta.type === 'single-product') return singleSamples(meta, { query, id })
  const { surface } = meta
  if (meta.type !== 'surface' || !hasSurfaceSamples(surface)) return []
  const samples = (ids?: number[], exclude?: number[], search?: string) =>
    recordSamples(surface, { ids, exclude, query: search })
  // A search result may lie outside the first page. Check its rule and
  // current owner visibility again when loading the actual preview.
  if (id !== undefined) {
    if (conditionsScore(meta.conditions, { route: 'surface', surface, entryId: id }) <= 0) return []
    return samples([id])
  }
  const { exact, general, excluded } = detailSampleRules(meta.conditions)
  const [specific, recent] = await Promise.all([
    exact.length ? samples(exact, undefined, query) : [],
    general ? samples(undefined, [...excluded, ...exact], query) : [],
  ])
  const byId = new Map(specific.map(item => [item.id, item]))
  return [...exact.flatMap(id => byId.get(id) ?? []), ...recent].slice(0, 40)
}

function publicPath({ type, surface }: SampleRules, { id, slug, artist }: {
  id: number; slug: string; artist?: { slug: string }
}) {
  if (isStudioSurface(surface)) return '/studios/' + id + (surface === 'studio-reviews' ? '/reviews' : '')
  if (!slug || slug.split('/').some(part => !part || part === '.' || part === '..')) return
  if (isMediaTerm(surface)) return TAXONOMY_INFO[MEDIA_TERM_TAXONOMIES[surface]].base + '/' + slug
  const segment = encodeURIComponent(slug)
  if (surface === 'member-profile') return '/u/' + segment
  if (surface === 'community-post') return '/feed/p/' + id
  if (surface === 'prompt-template') return '/prompts/templates/' + segment
  if (surface === 'business-profile') return '/businesses/' + segment
  if (type === 'single-post') return contentPath('post', slug)
  if (type === 'single-product') return contentPath('product', slug)
  if (!hasSurfaceSamples(surface)) return
  if (surface === 'browse-software-release') return `/software/${segment}/releases/${id}`
  if (isCollectionScope(surface)) return COLLECTION_PATHS[surface] + segment
  if (isForumScope(surface)) return FORUM_SCOPE_PATHS[surface] + segment
  if (surface === 'content-page') return contentPath('page', slug)
  if (surface === 'movie' || surface === 'series') return contentPath('title', slug)
  return contentPath(surface, slug, { artist: artist?.slug })
}

export async function detailOptions(meta: SampleRules, query?: string, choice?: string) {
  return (await availableDetails(meta, { query, choice })).map(item => ({
    key: 'entry:' + item.id, title: item.title, path: publicPath(meta, item),
  }))
}
