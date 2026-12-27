import type { Placement, ThemeTemplateMeta } from './theme-templates'

export type PageDestination = {
  id: string
  name: string
  href: string
  modules: string[]
  permission?: string
  frame?: boolean
}

export const PAGE_DESTINATIONS: PageDestination[] = [
  { id: 'home', name: 'صفحهٔ اول', href: '/', modules: [] },
  { id: 'blog', name: 'مجله', href: '/blog', modules: ['journal'], permission: 'cms.posts' },
  { id: 'shop', name: 'فروشگاه', href: '/products', modules: ['store'], permission: 'cms.products' },
  { id: 'music', name: 'موسیقی', href: '/music', modules: ['music'], permission: 'music.manage' },
  { id: 'cinema', name: 'فیلم و سریال', href: '/cinema', modules: ['cinema'], permission: 'cinema.manage' },
  { id: 'games', name: 'بازی', href: '/games', modules: ['games'], permission: 'games.manage' },
  { id: 'software', name: 'نرم‌افزار', href: '/software', modules: ['software'], permission: 'software.manage' },
  { id: 'forum', name: 'انجمن', href: '/forum', modules: ['forum'], permission: 'forum.moderate' },
  { id: 'vip', name: 'عضویت ویژه', href: '/vip', modules: ['membership'] },
  { id: 'feed', name: 'تازه‌های جامعه', href: '/feed', modules: ['community'], frame: true },
  { id: 'people', name: 'کاربران', href: '/people', modules: ['community'], frame: true },
  { id: 'businesses', name: 'کسب‌وکارها', href: '/businesses', modules: ['businesses'], frame: true },
  { id: 'prompts', name: 'پرامپت', href: '/prompts', modules: ['prompt-master'], frame: true },
  { id: 'celebrities', name: 'چهره‌ها', href: '/celebrities', modules: ['cinema', 'music'], frame: true },
  { id: 'studios', name: 'سازندگان', href: '/studios', modules: ['games', 'software'], frame: true },
]

export function atDestination(template: ThemeTemplateMeta, target: PageDestination) {
  const { kind, slug } = template.placement
  return template.type === 'page' && (kind === 'section' ? slug === target.id : kind === target.id)
}

export function destinationPlacement(target: PageDestination): Placement {
  const { id } = target
  const base = { postCategoryId: null, productCategoryId: null }
  return id === 'home' || id === 'blog' || id === 'shop'
    ? { ...base, kind: id, slug: '' }
    : { ...base, kind: 'section', slug: id, ...(target.frame ? { frame: true } : {}) }
}

// The same effective placement applies to publishing, removal, document writes and history.
export function placementPermissions(placement: Placement): string[] {
  const { kind, slug } = placement
  if (kind === 'none') return []
  if (kind === 'home') return ['settings.manage']
  const destination = PAGE_DESTINATIONS.find(d => d.id === (kind === 'section' ? slug : kind))
  if (!destination) return []
  return destination?.permission ? [destination.permission] : ['settings.manage']
}
