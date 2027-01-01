import { BROWSE_PAGES, HISTORY_SECTIONS, isHistorySurface, hasSurfaceSamples, isBrowseSurface, isBusinessSurface, isStudioSurface, BUILDER_SURFACES, SURFACE_LABELS, type BuilderSurface } from './builder-surfaces'
import type { Placement, ThemeTemplateMeta } from './theme-templates'

export type PageDestination = {
  id: string
  name: string
  href: string
  modules: string[]
  permission?: string
  frame?: boolean
  surface?: BuilderSurface
  archiveTarget?: 'blog' | 'shop'
  ownerFrame?: 'archive' | 'search' | 'not-found' | 'single-post' | 'single-product'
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

// Surface templates are matched by the theme resolver. They must never reserve a section slug.
const parents = { movie: 'cinema', series: 'cinema', track: 'music', album: 'music', game: 'games', software: 'software' } as const
export const DESIGN_DESTINATIONS: PageDestination[] = [
  ...PAGE_DESTINATIONS,
  { id: 'frame-single-post', ownerFrame: 'single-post', name: 'مقالهٔ مجله', href: '/blog', modules: ['journal'], permission: 'cms.posts' },
  { id: 'frame-single-product', ownerFrame: 'single-product', name: 'صفحهٔ محصول', href: '/products', modules: ['store'], permission: 'cms.products' },
  { id: 'frame-archive', ownerFrame: 'archive', name: 'آرشیو مجله و فروشگاه', href: '/blog?page=1', modules: ['journal', 'store'] },
  { id: 'frame-archive-blog', ownerFrame: 'archive', archiveTarget: 'blog', name: 'آرشیو مجله', href: '/blog?page=1', modules: ['journal'], permission: 'cms.posts' },
  { id: 'frame-archive-shop', ownerFrame: 'archive', archiveTarget: 'shop', name: 'آرشیو فروشگاه', href: '/products?sort=cheap', modules: ['store'], permission: 'cms.products' },
  { id: 'frame-search', ownerFrame: 'search', name: 'جست‌وجو', href: '/search', modules: ['search'] },
  { id: 'frame-not-found', ownerFrame: 'not-found', name: 'صفحهٔ ۴۰۴', href: '', modules: [] },
  ...BUILDER_SURFACES.map(surface => {
    if (isBrowseSurface(surface)) {
      const { section, href } = BROWSE_PAGES[surface]
      const owner = PAGE_DESTINATIONS.find(page => page.id === section)!
      return { ...owner, id: 'surface-' + surface, surface, href, name: SURFACE_LABELS[surface] }
    }
    if (isHistorySurface(surface)) {
      const section = HISTORY_SECTIONS[surface]
      const parent = PAGE_DESTINATIONS.find(page => page.id === section)!
      return { ...parent, id: 'surface-' + surface, surface, name: SURFACE_LABELS[surface], href: '/' + section + '/history' }
    }
    if (isBusinessSurface(surface)) return {
      id: 'surface-' + surface, surface, name: SURFACE_LABELS[surface], permission: 'businesses.manage',
      href: surface === 'business-activity' ? '/businesses/activity' : '/businesses', modules: ['businesses'],
    }
    if (surface === 'community-post') return {
      id: 'surface-community-post', surface, name: SURFACE_LABELS[surface], href: '/feed', modules: ['community'], permission: 'community.moderate',
    }
    if (surface === 'prompt-template') return {
      id: 'surface-prompt-template', surface, name: SURFACE_LABELS[surface], href: '/prompts/library', modules: ['prompt-master'], permission: 'prompts.manage',
    }
    if (surface === 'member-profile') return {
      id: 'surface-member-profile', surface, name: SURFACE_LABELS[surface], href: '/people', modules: ['community'], permission: 'community.moderate',
    }
    if (surface === 'celebrity') return {
      id: 'surface-celebrity', surface, name: SURFACE_LABELS[surface], href: '/celebrities', modules: ['cinema', 'music'],
    }
    if (isStudioSurface(surface)) return {
      id: 'surface-' + surface, surface, name: SURFACE_LABELS[surface], href: '/studios', modules: ['games', 'software'],
    }
    const parent = surface === 'content-page'
      ? { href: '', modules: [], permission: 'cms.pages' }
      : surface === 'account' || surface === 'dashboard'
        ? { href: '/dashboard', modules: [] }
        : PAGE_DESTINATIONS.find(page => page.id === parents[surface])!
    return { ...parent, id: 'surface-' + surface, surface, name: SURFACE_LABELS[surface] }
  }),
]

export function hasDestinationSamples(target: PageDestination) {
  return target.ownerFrame === 'single-post' || target.ownerFrame === 'single-product' || hasSurfaceSamples(target.surface)
}

/** Archive picker, permissions and matching must agree about the category owner. */
export function archiveCategoryTarget(target: string) {
  const match = /^(post|product)-category(-only)?:(\d{1,9})$/.exec(target)
  if (!match || (match[2] && match[3].startsWith('0'))) return
  return { section: match[1] === 'post' ? 'blog' : 'shop', id: Number(match[3]), exact: !!match[2] }
}

export function matchesDestinationType(template: ThemeTemplateMeta, target: PageDestination) {
  if (target.archiveTarget) {
    return template.type === 'archive' && template.conditions.some(rule =>
      rule.mode === 'include' && (rule.target === target.archiveTarget || archiveCategoryTarget(rule.target)?.section === target.archiveTarget))
  }
  if (target.ownerFrame) return template.type === target.ownerFrame && (template.type !== 'single-post' || template.generation === 1)
  return target.surface
    ? template.type === 'surface' && template.surface === target.surface
    : template.type === 'page'
}

export function surfaceDefaultScope(template: ThemeTemplateMeta) {
  if (template.conditions.length !== 1 || template.conditions[0].mode !== 'include') return
  const scope = template.conditions[0].target
  if (template.type === 'archive' && (scope === 'blog' || scope === 'shop')) return scope
  if (scope === 'all' && (template.type === 'surface' || template.type === 'archive' || template.type === 'search' || template.type === 'not-found')) return scope
}

export function isSurfaceDefault(template: ThemeTemplateMeta) {
  return surfaceDefaultScope(template) === 'all'
}

/** Ranked article and product templates may coexist. The simple picker can
 * replace just one unconditional default, never a mixed rule. */
export function hasGeneralInclude(template: ThemeTemplateMeta, target?: PageDestination) {
  if (target?.archiveTarget) return template.conditions.some(rule => rule.mode === 'include' && rule.target === target.archiveTarget)
  return template.conditions.some(rule => rule.mode === 'include' && (
    rule.target === 'all' || (template.type === 'single-post' && rule.target === 'posts') ||
    (template.type === 'single-product' && rule.target === 'products')
  ))
}

export function isDestinationDefault(template: ThemeTemplateMeta, target?: PageDestination) {
  if (target?.archiveTarget) return template.type === 'archive' && surfaceDefaultScope(template) === target.archiveTarget
  if (template.type === 'single-post' || template.type === 'single-product') {
    return (template.type !== 'single-post' || template.generation === 1) &&
      template.conditions.length === 1 && hasGeneralInclude(template)
  }
  return isSurfaceDefault(template)
}

export function atDestination(template: ThemeTemplateMeta, target: PageDestination) {
  if (target.surface || target.ownerFrame) return matchesDestinationType(template, target) && isDestinationDefault(template, target)
  const { kind, slug } = template.placement
  return template.type === 'page' && (kind === 'section' ? slug === target.id : kind === target.id)
}

export function destinationPlacement(target: PageDestination): Placement {
  if (target.surface || target.ownerFrame) throw new Error('Surface defaults use theme conditions')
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

export function templatePermissions(template: ThemeTemplateMeta): string[] {
  if (template.type === 'archive' && template.status === 'published') {
    const targets = template.conditions.filter(c => c.mode === 'include').map(c => c.target)
    return archivePermissions(targets)
  }
  if (template.type !== 'surface') return placementPermissions(template.placement)
  if (template.status !== 'published') return []
  const destination = DESIGN_DESTINATIONS.find(d => d.surface && d.surface === template.surface)
  return destination ? destinationPermissions(destination) : []
}

function archivePermissions(targets: string[]) {
  const scopes = targets.map(target => archiveCategoryTarget(target)?.section ?? target)
  const permissions: string[] = []
  if (scopes.includes('all') || scopes.includes('blog')) permissions.push('cms.posts')
  if (scopes.includes('all') || scopes.includes('shop')) permissions.push('cms.products')
  return permissions
}

export function destinationPermissions(target: PageDestination) {
  if (target.surface === 'celebrity') return ['cinema.manage', 'music.manage']
  // Layout permissions follow the two displayed catalogs. This grants no right to edit studio records.
  if (isStudioSurface(target.surface)) return target.surface === 'studio-reviews'
    ? ['games.manage', 'software.manage', 'reviews.moderate']
    : ['games.manage', 'software.manage']
  if (target.ownerFrame === 'archive') return archivePermissions([target.archiveTarget ?? 'all'])
  return target.permission ? [target.permission] : []
}
