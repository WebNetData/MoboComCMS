export const SUPPORT_SOURCE_TYPES = [
  { id: 'product', label: 'محصولات' }, { id: 'post', label: 'مجله' },
  { id: 'software', label: 'نرم‌افزار' }, { id: 'game', label: 'بازی' }, { id: 'title', label: 'فیلم و سریال' },
  { id: 'album', label: 'آلبوم' }, { id: 'track', label: 'آهنگ' },
] as const
export type SupportSourceType = typeof SUPPORT_SOURCE_TYPES[number]['id']
export type KnowledgeSettings = { enabled: boolean; types: SupportSourceType[]; maxSources: number; pagePaths?: string }
export const DEFAULT_KNOWLEDGE: KnowledgeSettings = { enabled: true, types: ['product', 'post'], maxSources: 3 }

export function supportPageSlugs(value: unknown): string[] {
  if (typeof value !== 'string') return []
  const slugs = value.slice(0, 2048).split(/[\s,،]+/u).flatMap(path => {
    if (!path.startsWith('/p/')) return []
    try {
      const slug = decodeURIComponent(path.slice(3))
      return /^[\p{L}\p{M}\p{N}_\u200c-]{1,120}$/u.test(slug) ? [slug] : []
    } catch { return [] }
  })
  return [...new Set(slugs)].slice(0, 8)
}

export function normalizeKnowledge(value: unknown): KnowledgeSettings {
  const v = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
  const pageSlugs = supportPageSlugs(v.pagePaths)
  return { enabled: v.enabled !== false, types: Array.isArray(v.types) ? [...new Set(v.types.filter((x): x is SupportSourceType => SUPPORT_SOURCE_TYPES.some(t => t.id === x)))] : [...DEFAULT_KNOWLEDGE.types], maxSources: Math.max(1, Math.min(5, Math.floor(Number(v.maxSources)) || 3)), ...(pageSlugs.length ? { pagePaths: pageSlugs.map(slug => `/p/${slug}`).join('\n') } : {}) }
}
