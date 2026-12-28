import { isModuleEnabled } from '@/extensions/server/modules'
import { isStoreEnabled } from '@/modules/catalog/server/storefront'
import { parseShopQuery } from '@/modules/store/domain/store'
import { archiveSamples, type ArchiveOption } from '@/modules/site/domain/preview-samples'
import type { ThemeTemplateMeta } from '@/modules/site/domain/theme-templates'
import { closedSectionPlugins } from './maintenance'
import { getPostCategoryOptions, getProductCategoryOptions } from './theme-templates'

export async function availableArchives(meta: ThemeTemplateMeta) {
  if (meta.type !== 'archive') return []
  const closed = await closedSectionPlugins()
  const available = async (id: string) => !closed.has(id) && await isModuleEnabled(id)
  const [blog, shop] = await Promise.all([
    available('journal'),
    available('store').then(enabled => enabled && isStoreEnabled()),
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
