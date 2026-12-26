import type { Prisma } from '@prisma/client'
import { getPublicExtensionRuntime } from '@/extensions/server/state'
import { publicProductWhere } from '@/modules/catalog/domain/product-publication'
import { publicPostFields, translationSourceIsPublic } from '@/modules/content/server/translations/source'
import { siteLinkDisabled } from '@/modules/site/config/visibility'
import { MAINTENANCE_SECTIONS, sectionOfPath } from '@/modules/site/domain/maintenance'
import { closedSectionPlugins, maintenanceBases } from '@/modules/site/server/maintenance'
import { publicRouteAliases, readRoutingState } from '@/modules/site/server/routes/state'
import { TAXONOMY_INFO } from '@/modules/taxonomy/domain/taxonomy'
import { toInternalPath } from '@/shared/routing/aliases'
import { matchPermalink } from '@/shared/routing/permalinks'

// Exact guest destinations. A module manifest also owns private routes, so its prefixes cannot prove visibility.
const guestPaths = new Set([
  '/', '/search', '/plans', '/vip', '/newsletter', '/advertise', '/copyright', '/collections',
  '/cloud', '/hosting', '/servers', '/domains', '/pay', '/pay/apply',
  '/blog', '/products', '/compare', '/feed', '/people', '/celebrities', '/businesses',
  '/repository', '/prompts', '/prompts/library', '/forum', '/forum/latest', '/forum/top', '/forum/unanswered',
  '/software', '/software/browse', '/games', '/games/browse', '/games/calendar', '/games/top', '/games/franchises',
  '/music', '/music/browse', '/music/albums', '/music/artists', '/music/playlists', '/music/language',
  '/cinema', '/cinema/browse', '/cinema/calendar',
])
const publicFilters = new Set([
  'category', 'page', 'sort', 'q', 'type', 'platform', 'license', 'kind', 'dubbed',
  'section', 'role', 'discounted', 'files',
])
const categoryBases = Object.values(TAXONOMY_INFO).map(({ base }) => base)

async function publicLinkScope(reader: Prisma.TransactionClient) {
  const [runtime, closed, routing, storeSetting] = await Promise.all([
    getPublicExtensionRuntime(reader), closedSectionPlugins(reader), readRoutingState(reader),
    reader.setting.findUnique({ where: { key: 'storeEnabled' }, select: { value: true } }),
  ])
  const aliases = publicRouteAliases(routing.aliases)
  const bases = maintenanceBases()
  const closedBases = Object.fromEntries(MAINTENANCE_SECTIONS.filter(({ plugin }) => closed.has(plugin))
    .map(({ id }) => [id, bases[id]]))
  const noPublicSections = MAINTENANCE_SECTIONS.every(({ plugin }) => closed.has(plugin))
  const discoveryRuntime = Object.fromEntries(Object.entries(runtime).map(([id, state]) =>
    [id, closed.has(id) ? { ...state, enabled: false } : state]))
  const storeOn = runtime.store?.enabled === true && storeSetting?.value === 'true'

  return (href: string) => {
    if (noPublicSections || !href.startsWith('/') || href.startsWith('//') || /[\s\\\x00-\x1f]/.test(href)) return null
    try {
      const encodedPath = href.split(/[?#]/, 1)[0]
      const rawPath = decodeURIComponent(encodedPath)
      if (/%2f/i.test(encodedPath) || /[\\%?#\s\x00-\x1f]/.test(rawPath) || rawPath.includes('//') ||
          rawPath.split('/').some(segment => segment === '.' || segment === '..')) return null
      const url = new URL(href, 'https://navigation.invalid')
      if ([...url.searchParams.keys()].some(key => !publicFilters.has(key))) return null
      const pathname = url.pathname.replace(/\/$/, '') || '/'
      const permalink = matchPermalink(pathname, routing.permalinks, aliases)
      const path = permalink?.internal ?? toInternalPath(pathname, aliases)
      if (sectionOfPath(path, closedBases) || siteLinkDisabled(path + url.search, discoveryRuntime) ||
          (!storeOn && /^\/(products|compare)(\/|$)/.test(path))) return null
      return { path, params: url.searchParams, slug: permalink?.slug }
    } catch {
      return null
    }
  }
}

/** Saved labels grant no authority over their destinations. Verify supported dynamic targets. */
export async function publicTranslationLinks(reader: Prisma.TransactionClient) {
  const link = await publicLinkScope(reader)
  return async (href: string) => {
    const target = link(href)
    if (!target) return false
    const { path, params } = target
    const category = params.get('category')
    if (category && path === '/blog') return Boolean(await reader.postCategory.findUnique({ where: { slug: category }, select: { id: true } }))
    if (category && path === '/products') return Boolean(await reader.productCategory.findUnique({ where: { slug: category }, select: { id: true } }))
    if (guestPaths.has(path)) return true
    const detail = /^\/(p|blog|products)\/([^/]+)$/.exec(path)
    if (!detail) return false
    const slug = target.slug ?? decodeURIComponent(detail[2])
    if (detail[1] === 'p') {
      const page = await reader.page.findUnique({ where: { slug }, select: { status: true } })
      return page?.status === 'PUBLISHED'
    }
    if (detail[1] === 'products') {
      return Boolean(await reader.product.findFirst({ where: { slug, ...publicProductWhere }, select: { id: true } }))
    }
    const post = await reader.post.findUnique({ where: { slug }, select: publicPostFields })
    return !!post && await translationSourceIsPublic(post, reader)
  }
}

/** Category rows come exclusively from the guest navigation owner at each stage. */
export async function publicCategoryTranslationLinks(reader: Prisma.TransactionClient) {
  const link = await publicLinkScope(reader)
  return (href: string) => {
    const target = link(href)
    if (!target) return false
    const { path, params } = target
    if (params.get('category')) return ['/blog', '/products', '/businesses', '/prompts/library'].includes(path)
    return categoryBases.some(base => path.startsWith(base + '/')) || /^\/(?:p|forum\/c)\/[^/]+$/.test(path)
  }
}
