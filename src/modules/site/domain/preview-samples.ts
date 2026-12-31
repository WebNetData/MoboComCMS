import { surfaceCondition } from './builder-surfaces'
import { categoryLineage } from './categories'
import { conditionsScore, type ConditionRule } from './theme-templates'

export type ArchiveSection = 'blog' | 'shop'
export type ArchiveOption = { key: string; section: ArchiveSection; fa: string; en: string }
export type ArchiveSample = ArchiveOption & { slug?: string }
type Category = { id: number; slug: string; name: string; nameEn?: string | null; parentId: number | null }

/** Use the same ancestry and include/exclude precedence as the public archive frame. */
export function archiveSamples(section: ArchiveSection, categories: Category[], rules: ConditionRule[]) {
  const blog = section === 'blog'
  const allowed = (archiveCategoryIds: number[]) => conditionsScore(rules, {
    route: 'archive', archiveOf: blog ? 'posts' : 'products', archiveCategoryIds,
  }) > 0
  const samples: ArchiveSample[] = []
  if (allowed([])) samples.push({ section, key: section,
    fa: blog ? 'همهٔ مطالب مجله' : 'همهٔ محصولات', en: blog ? 'All articles' : 'All products' })
  const byId = new Map(categories.map(item => [item.id, item]))
  for (const item of categories) {
    if (!item.slug) continue
    const path = categoryLineage(item, byId)
    if (!allowed(path.map(category => category.id))) continue
    path.reverse()
    samples.push({ key: section + ':' + item.id, section, slug: item.slug,
      fa: path.map(node => node.name).join(' / '), en: path.map(node => node.nameEn || node.name).join(' / ') })
  }
  return samples
}

export function previewQuery(value: unknown) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80) || 'موبوکام' : 'موبوکام'
}

// An explicit starting page is different from the automatic sample.
// Keep typed search text distinct from the editor action in shared preview URLs.
export const SEARCH_START_SAMPLE = 'search:start'
export function searchSampleText(value: string) {
  return value === SEARCH_START_SAMPLE ? '' : value.replace(/^search:query:/, '')
}
export function searchSampleValue(text: string) {
  const term = text.trim()
  return term.startsWith('search:') ? 'search:query:' + term : term
}
export function searchPreviewQuery(value: unknown) {
  if (value === SEARCH_START_SAMPLE) return ''
  return previewQuery(typeof value === 'string' ? searchSampleText(value) : value)
}

export function selectArchive(samples: ArchiveSample[], key: unknown) {
  if (key === undefined || key === '') return samples[0]
  return typeof key === 'string' ? samples.find(item => item.key === key) : undefined
}

export function isDetailTemplate(type: string | null) {
  return type === 'surface' || type === 'single-post' || type === 'single-product'
}

export type DetailOption = { key: string; title: string; path?: string }

export const DETAIL_SAMPLE_LABELS = {
  'single-post': ['Sample article', 'مقالهٔ نمونه'],
  'single-product': ['Sample product', 'محصول نمونه'],
  surface: ['Sample entry', 'محتوای نمونه'],
} as const

export function detailSampleRules(rules: ConditionRule[]) {
  const allowed = (entryId?: number) => conditionsScore(rules, { route: 'surface', entryId }) > 0
  const exact = new Set<number>()
  const excluded = new Set<number>()
  for (const rule of rules) {
    if (rule.target === 'all' || !surfaceCondition(rule.target)) continue
    const id = Number(rule.target.slice(6))
    if (allowed(id)) exact.add(id)
    else excluded.add(id)
  }
  return { general: allowed(), exact: [...exact], excluded: [...excluded] }
}

export function selectDetail<T extends { id: number }>(samples: T[], key: unknown) {
  if (key === undefined || key === '') return samples[0]
  return typeof key === 'string' ? samples.find(item => key === 'entry:' + item.id) : undefined
}
