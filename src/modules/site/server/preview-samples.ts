import { isModuleEnabled } from '@/extensions/server/modules'
import { isStoreEnabled } from '@/modules/catalog/server/storefront'
import { parseShopQuery } from '@/modules/store/domain/store'
import { BROWSE_PAGES, COLLECTION_PATHS, isCollectionScope, MEDIA_TERM_TAXONOMIES, isBrowseSurface, isForumScope, isMediaTerm, isSampleScope, isProfileSurface, isStudioSurface, type SampleScope } from '../domain/builder-surfaces'
import { TAXONOMY_INFO, ancestry } from '@/modules/taxonomy/domain/taxonomy'
import { conditionsScore } from '@/modules/site/domain/theme-templates'
import { surfaceDefaultScope } from '@/modules/site/domain/page-destinations'
import { archiveSamples, detailSampleRules, type ArchiveOption } from '@/modules/site/domain/preview-samples'
import type { ThemeTemplateMeta } from '@/modules/site/domain/theme-templates'
import { singleSamples } from './single-preview-samples'
import { profileSamples, surfaceExamples } from './builder-surfaces'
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
export async function browseScopeSamples(surface: SampleScope, filter: {
  ids?: number[]; exclude?: number[]; query?: string
} = {}) {
  const limit = filter.ids ? Math.min(filter.ids.length, 200) : 40
  if (isProfileSurface(surface)) return profileSamples(surface, { ...filter, limit })
  const section = BROWSE_PAGES[surface].section
  if (!await isModuleEnabled(section) || (await closedSectionPlugins()).has(section)) return []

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

export async function availableDetails(meta: ThemeTemplateMeta, { query, choice }: { query?: string; choice?: unknown } = {}) {
  if (meta.type === 'single-post' || meta.type === 'single-product') return singleSamples(meta)
  const { surface } = meta
  if (meta.type === 'surface' && isSampleScope(surface)) {
    // A selected sample can be outside the first page. Check its current rule
    // and owner visibility again on each preview, independently of the picker.
    if (choice !== undefined && choice !== '') {
      if (typeof choice !== 'string' || !/^entry:[1-9]\d{0,8}$/.test(choice)) return []
      const entryId = Number(choice.slice(6))
      if (conditionsScore(meta.conditions, { route: 'surface', surface, entryId }) <= 0) return []
      return browseScopeSamples(surface, { ids: [entryId] })
    }
    const { exact, general, excluded } = detailSampleRules(meta.conditions)
    const [specific, remaining] = await Promise.all([
      exact.length ? browseScopeSamples(surface, { ids: exact, query }) : [],
      general ? browseScopeSamples(surface, { query, exclude: [...excluded, ...exact] }) : [],
    ])
    const byId = new Map(specific.map(item => [item.id, item]))
    return [...exact.flatMap(id => byId.get(id) ?? []), ...remaining].slice(0, 40)
  }
  if (meta.type !== 'surface' || !surface || isBrowseSurface(surface) || surface === 'account' || surface === 'dashboard') return []
  const plugin = surface === 'content-page' || isProfileSurface(surface) ? null : { movie: 'cinema', series: 'cinema', track: 'music', album: 'music', game: 'games', software: 'software' }[surface]
  if (plugin && (!await isModuleEnabled(plugin) || (await closedSectionPlugins()).has(plugin))) return []

  // Preserve include order for explicit examples, even outside the newest sixteen.
  const { exact, general, excluded } = detailSampleRules(meta.conditions)
  const [specific, recent] = await Promise.all([
    exact.length ? surfaceExamples(surface, exact) : [],
    general ? surfaceExamples(surface, undefined, [...excluded, ...exact]) : [],
  ])
  const byId = new Map(specific.map(item => [item.id, item]))
  return [...exact.flatMap(id => byId.get(id) ?? []), ...recent]
}

export async function detailOptions(meta: ThemeTemplateMeta, query?: string) {
  const scope = meta.surface
  return (await availableDetails(meta, { query })).map(({ id, title, slug }) => ({
    key: 'entry:' + id, title,
    ...(scope === 'celebrity' && { path: '/celebrities/' + encodeURIComponent(slug) }),
    ...(isStudioSurface(scope) && { path: '/studios/' + id + (scope === 'studio-reviews' ? '/reviews' : '') }),
    ...(isMediaTerm(scope) && { path: TAXONOMY_INFO[MEDIA_TERM_TAXONOMIES[scope]].base + '/' + slug }),
    ...(isCollectionScope(scope) && { path: COLLECTION_PATHS[scope] + encodeURIComponent(slug) }),
    ...(isForumScope(scope) && {
      path: (scope === 'browse-forum-category' ? '/forum/c/' : '/forum/tag/') + encodeURIComponent(slug),
    }),
  }))
}
