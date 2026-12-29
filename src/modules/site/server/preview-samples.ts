import { isModuleEnabled } from '@/extensions/server/modules'
import { isStoreEnabled } from '@/modules/catalog/server/storefront'
import { parseShopQuery } from '@/modules/store/domain/store'
import { isBrowseSurface } from '../domain/builder-surfaces'
import { surfaceDefaultScope } from '@/modules/site/domain/page-destinations'
import { archiveSamples, detailSampleRules, type ArchiveOption } from '@/modules/site/domain/preview-samples'
import type { ThemeTemplateMeta } from '@/modules/site/domain/theme-templates'
import { singleSamples } from './single-preview-samples'
import { surfaceExamples } from './builder-surfaces'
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

export async function availableDetails(meta: ThemeTemplateMeta) {
  if (meta.type === 'single-post' || meta.type === 'single-product') return singleSamples(meta)
  const { surface } = meta
  if (meta.type !== 'surface' || !surface || isBrowseSurface(surface) || surface === 'account' || surface === 'dashboard') return []
  const plugin = surface === 'content-page' ? null : { movie: 'cinema', series: 'cinema', track: 'music', album: 'music', game: 'games', software: 'software' }[surface]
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

export async function detailOptions(meta: ThemeTemplateMeta) {
  return (await availableDetails(meta)).map(({ id, title }) => ({ key: 'entry:' + id, title }))
}
