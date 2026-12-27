import { toPublicPath, contentPath } from '@/platform/routing/aliases'
import { loadRouteAliases, publicRouteAliases } from '@/modules/site/server/routes'
import { listLocalizedPublications, publishedIndexes } from '@/modules/content/server/translations/public'
import { publicationAlternates, translatedLocales } from '@/modules/content/domain/publication-locales'
import type { MetadataRoute } from 'next'
import { headers } from 'next/headers'
import { db } from '@/platform/database/prisma'
import { getSettings } from '@/modules/settings/server'
import { listPublishedSections } from '@/modules/site/server/theme-templates'
import { BUILTIN_SECTIONS } from '@/modules/site/domain/theme-templates'
import { getPublicExtensionRuntime } from '@/extensions/server/state'
import { pathDisabled } from '@/platform/extensions/contracts'
import { loadMaintenance, maintenanceBases, closedSectionPlugins } from '@/modules/site/server/maintenance'
import { pathClosed } from '@/modules/site/domain/maintenance'
import { MAINTENANCE_SECTIONS } from '@/modules/site/domain/maintenance'
import { livePostWhere } from '@/modules/journal/domain/journal'
import { publicProductWhere } from '@/modules/catalog/domain/product-publication'
import { entitySitemap, forumSitemap } from '@/modules/seo/server/sitemap-entities'
import type { SitemapDirectorySection } from '@/modules/seo/domain/edition-audit'
import { publicCelebrities } from '@/modules/celebrities/server/celebrities'
import { CELEBRITY_DIRECTORY_TABS } from '@/modules/celebrities/domain/celebrities'
import type { ItemType } from '@/modules/content/domain/items'
import { originalFormSitemapRows } from '@/modules/forms/server/localization-sitemap'
import { businessSitemapRows } from '@/modules/businesses/server/businesses'
import { cloudRequestOrigin, publicCloudCanonicalUrls } from '@/modules/site/server/cloud-urls'
import { publicCommunityTagPaths } from '@/modules/community/server/community'
import { publicRepositorySeoRows } from '@/modules/repository/server/vendor'
import { publicPackagePagePaths } from '@/modules/packages/server/runtime'
import { publicShopSeoRows } from '@/modules/marketplace/server/marketplace'

type SitemapSource = MetadataRoute.Sitemap[number] & { section?: 'page' | 'form' | ItemType | SitemapDirectorySection }

export async function publicSitemapSources() {
  await loadRouteAliases()
  const musicUrls = new Map<string, string>()
  const settings = await getSettings().catch(() => null)
  const base = (settings?.siteUrl || process.env.NEXTAUTH_URL || 'http://localhost:3000').replace(/\/+$/, '')
  const now = new Date()

  const entries: SitemapSource[] = [
    { url: `${base}/`, section: 'site-index', lastModified: now, changeFrequency: 'daily', priority: 1 },
    ...(settings?.storeEnabled === 'true' ? [{ url: `${base}/products`, section: 'section-directory' as const, lastModified: now, changeFrequency: 'weekly' as const, priority: 0.8 }] : []),
    { url: `${base}/blog`, section: 'magazine-index', lastModified: now, changeFrequency: 'daily', priority: 0.8 },
    { url: `${base}/blog?page=1`, section: 'magazine-category', changeFrequency: 'weekly', priority: 0.4 },
    { url: `${base}/vip`, section: 'membership-index', lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${base}/forum`, section: 'section-directory', lastModified: now, changeFrequency: 'hourly', priority: 0.7 },
    ...['/forum/activity', '/forum/badges', '/forum/categories', '/forum/clubs', '/forum/g', '/forum/leaderboard', '/forum/latest', '/forum/solved', '/forum/staff', '/forum/top', '/forum/unanswered', '/forum/users'].map(path => ({
      url: base + path, section: 'section-directory' as const, changeFrequency: 'weekly' as const, priority: 0.5,
    })),
    { url: `${base}/businesses`, section: 'section-directory', changeFrequency: 'weekly', priority: 0.7 },
    { url: `${base}/pay`, section: 'public-service', changeFrequency: 'weekly', priority: 0.7 },
  ]

  const repository = await publicRepositorySeoRows(0, 5000)
  if (repository) {
    entries.push({ url: base + '/repository', section: 'repository-index', changeFrequency: 'weekly', priority: 0.6 })
    for (const { path, updatedAt } of repository) {
      if (path) entries.push({ url: base + path, section: 'repository-package', lastModified: updatedAt, changeFrequency: 'weekly' })
    }
  }

  try {
    const [pages, posts, products, postCats, productCats] = await Promise.all([
      db.page.findMany({ where: { status: 'PUBLISHED' }, select: { slug: true, updatedAt: true } }),
      db.post.findMany({ where: livePostWhere(now), select: { slug: true, updatedAt: true } }),
      db.product.findMany({ where: publicProductWhere, select: { slug: true, updatedAt: true } }),
      db.postCategory.findMany({ select: { slug: true } }),
      db.productCategory.findMany({ select: { slug: true } }),
    ])

    for (const p of pages) entries.push({ url: `${base}/p/${p.slug}`, section: 'page', lastModified: p.updatedAt, changeFrequency: 'monthly', priority: 0.6 })
    for (const p of posts) entries.push({ url: `${base}/blog/${p.slug}`, section: 'post', lastModified: p.updatedAt, changeFrequency: 'weekly', priority: 0.7 })
    if (settings?.storeEnabled === 'true') for (const p of products) entries.push({ url: `${base}/products/${p.slug}`, section: 'product', lastModified: p.updatedAt, changeFrequency: 'weekly', priority: 0.6 })
    for (const c of postCats) entries.push({ url: `${base}/blog?category=${encodeURIComponent(c.slug)}`, section: 'magazine-category', changeFrequency: 'weekly', priority: 0.4 })
    for (const page of await listPublishedSections()) {
      const { slug } = page.placement
      entries.push({
        url: `${base}/${slug}`, section: BUILTIN_SECTIONS.has(slug) ? undefined : 'studio-section',
        lastModified: new Date(page.updatedAt || now), changeFrequency: 'daily', priority: 0.7,
      })
    }
    if (settings?.storeEnabled === 'true') {
      const filters = [...productCats.map(c => `category=${encodeURIComponent(c.slug)}`), 'kind=VIRTUAL', 'kind=PHYSICAL', 'files=1']
      for (const query of filters) entries.push({ url: `${base}/products?${query}`, section: 'store-listing', changeFrequency: 'weekly', priority: 0.4 })
    }
  } catch {
    // a sitemap must never fail the build/deploy — static routes are enough
  }

  // Music, film & series, games and VIP (filtered below when their module is off).
  try {
    const live = { status: 'PUBLISHED', publishedAt: { lte: now }, audienceGroups: '' }
    const [tracks, albums, artists, titles, games, people] = await Promise.all([
      db.musicTrack.findMany({ where: { ...live, album: { isNot: { audienceGroups: { not: '' } } } }, select: { slug: true, updatedAt: true, artist: { select: { slug: true } } }, orderBy: { publishedAt: 'desc' }, take: 5000 }),
      db.musicAlbum.findMany({ where: live, select: { slug: true, updatedAt: true, artist: { select: { slug: true } } }, take: 2000 }),
      db.musicArtist.findMany({ select: { id: true, slug: true, updatedAt: true }, take: 2000 }),
      db.cinemaTitle.findMany({ where: live, select: { slug: true, updatedAt: true }, take: 5000 }),
      db.gameTitle.findMany({ where: live, select: { slug: true, updatedAt: true }, take: 5000 }),
      publicCelebrities(now),
    ])
    entries.push(
      { url: `${base}/music`, section: 'media-home', lastModified: now, changeFrequency: 'daily', priority: 0.8 },
      { url: `${base}/cinema`, section: 'media-home', lastModified: now, changeFrequency: 'daily', priority: 0.8 },
      { url: `${base}/games`, section: 'media-home', lastModified: now, changeFrequency: 'daily', priority: 0.8 },
      { url: `${base}/games/calendar`, section: 'section-directory', lastModified: now, changeFrequency: 'daily', priority: 0.6 },
      { url: `${base}/games/top`, section: 'section-directory', lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
      { url: `${base}/games/franchises`, section: 'section-directory', lastModified: now, changeFrequency: 'weekly', priority: 0.5 },
      ...['/music/albums', '/music/browse', '/music/playlists', '/cinema/browse', '/games/browse', '/software/browse'].map(path => ({
        url: base + path, section: 'section-directory' as const, changeFrequency: 'daily' as const, priority: 0.6,
      })),
    )
    for (const row of tracks) musicUrls.set('/music/track/' + encodeURIComponent(row.slug), contentPath('track', row.slug, { artist: row.artist.slug }))
    for (const row of albums) musicUrls.set('/music/album/' + encodeURIComponent(row.slug), contentPath('album', row.slug, { artist: row.artist.slug }))
    for (const row of tracks) entries.push({ url: `${base}/music/track/${row.slug}`, section: 'track', lastModified: row.updatedAt, changeFrequency: 'monthly', priority: 0.6 })
    for (const row of albums) entries.push({ url: `${base}/music/album/${row.slug}`, section: 'album', lastModified: row.updatedAt, changeFrequency: 'monthly', priority: 0.6 })
    // An artist with a person page redirects there: only the final address belongs here.
    const moved = new Set(people.map((row) => row.musicArtistId))
    for (const row of people) entries.push({ url: `${base}/celebrities/${row.slug}`, section: 'person', lastModified: row.updatedAt, changeFrequency: 'weekly', priority: 0.5 })
    for (const row of artists) if (!moved.has(row.id)) entries.push({ url: `${base}/music/artist/${row.slug}`, section: 'artist', lastModified: row.updatedAt, changeFrequency: 'weekly', priority: 0.5 })
    for (const row of titles) entries.push({ url: `${base}/cinema/${row.slug}`, section: 'title', lastModified: row.updatedAt, changeFrequency: 'weekly', priority: 0.7 })
    for (const row of games) entries.push({ url: `${base}/games/${row.slug}`, section: 'game', lastModified: row.updatedAt, changeFrequency: 'weekly', priority: 0.7 })
    const franchises = await db.gameFranchise.findMany({ where: { games: { some: live } }, select: { slug: true, updatedAt: true }, take: 2000 })
    for (const row of franchises) entries.push({ url: `${base}/games/franchise/${row.slug}`, lastModified: row.updatedAt, changeFrequency: 'monthly', priority: 0.5 })
  } catch {
    // media tables may not be migrated yet
  }

  // Software downloads and public forum boards/threads (VIP boards stay out).
  try {
    const [software, forum, entities] = await Promise.all([
      db.softwareTitle.findMany({ where: { status: 'PUBLISHED', audienceGroups: '', publishedAt: { lte: now } }, select: { slug: true, updatedAt: true }, take: 5000 }),
      // Forums and topics come from the forum's own rule for what a visitor may read (a forum of one group, a club, a section are not public by a column).
      forumSitemap().catch(() => []),
      entitySitemap(now).catch(() => []),
    ])
    entries.push({ url: `${base}/software`, section: 'media-home', lastModified: now, changeFrequency: 'daily', priority: 0.8 })
    entries.push({ url: `${base}/software/releases`, section: 'section-directory', changeFrequency: 'daily', priority: 0.6 })
    for (const row of software) entries.push({ url: `${base}/software/${row.slug}`, section: 'software', lastModified: row.updatedAt, changeFrequency: 'weekly', priority: 0.7 })
    for (const row of [...forum, ...entities]) entries.push({ url: `${base}${row.path}`, section: row.section, ...(row.lastModified ? { lastModified: row.lastModified } : {}), changeFrequency: row.changeFrequency, priority: row.priority })
    entries.push({ url: `${base}/cinema/calendar`, section: 'section-directory', lastModified: now, changeFrequency: 'daily', priority: 0.5 })
  } catch {
    // tables may not be migrated yet
  }

  try {
    const templates = await db.promptTemplate.findMany({ where: { status: 'PUBLISHED', publishedAt: { lte: now }, audienceGroups: '' }, select: { slug: true, updatedAt: true }, take: 5000 })
    entries.push({ url: base + '/prompts', section: 'public-service', changeFrequency: 'weekly', priority: 0.7 }, { url: base + '/prompts/library', section: 'section-directory', changeFrequency: 'weekly', priority: 0.6 })
    for (const template of templates) entries.push({ url: base + '/prompts/templates/' + template.slug, section: 'prompt', lastModified: template.updatedAt, changeFrequency: 'monthly', priority: 0.5 })
  } catch { /* new additive table may not be migrated yet */ }

  const [forms, businesses] = await Promise.all([
    originalFormSitemapRows(5000).catch(() => []),
    businessSitemapRows(5000).catch(() => []),
  ])
  for (const row of forms) entries.push({ url: base + row.path, section: 'form', lastModified: row.updatedAt, changeFrequency: 'monthly' })
  for (const row of businesses) entries.push({ url: base + row.path, section: 'business', lastModified: row.updatedAt, changeFrequency: 'monthly' })

  // Disabled feature modules (journal, VPN plans, store …) leave the sitemap.
  const runtime = await getPublicExtensionRuntime().catch(() => null)
  const aliases = publicRouteAliases(await loadRouteAliases())
  const publish = (entry: SitemapSource) => {
    try { const url = new URL(entry.url); return { ...entry, url: `${url.origin}${musicUrls.get(url.pathname) ? musicUrls.get(url.pathname)! + url.search : toPublicPath(url.pathname + url.search, aliases)}` } } catch { return entry }
  }
  // A section in maintenance leaves the sitemap too: its pages answer 503 until it is opened again.
  const maintenance = await loadMaintenance().catch(() => null), bases = maintenanceBases()
  const closed = await closedSectionPlugins()
  if (runtime?.vpn?.enabled && !closed.has('vpn')) {
    entries.push({ url: base + '/plans', section: 'public-service', lastModified: now, changeFrequency: 'daily', priority: 0.9 })
  }
  for (const path of await publicPackagePagePaths().catch(() => [])) {
    entries.push({ url: base + path, section: 'package-page', changeFrequency: 'weekly', priority: 0.4 })
  }
  if (runtime?.marketplace?.enabled && settings?.storeEnabled === 'true') {
    for (const { path } of await publicShopSeoRows(0, 5000)) {
      entries.push({ url: base + path, section: 'seller-shop', changeFrequency: 'weekly', priority: 0.4 })
    }
  }
  entries.push({ url: base + '/newsletter', section: 'public-service', changeFrequency: 'monthly', priority: 0.4 })
  for (const [module, path] of [['ads', '/advertise'], ['copyright', '/copyright']] as const) {
    if (runtime?.[module]?.enabled && !closed.has(module)) {
      entries.push({ url: base + path, section: 'public-service', changeFrequency: 'monthly', priority: 0.4 })
    }
  }
  if (runtime?.community?.enabled && !closed.has('community')) {
    entries.push(
      { url: base + '/feed', section: 'section-directory', changeFrequency: 'daily', priority: 0.6 },
      { url: base + '/people', section: 'section-directory', changeFrequency: 'daily', priority: 0.5 },
    )
    for (const path of await publicCommunityTagPaths()) {
      entries.push({ url: base + path, section: 'community-tag', changeFrequency: 'weekly', priority: 0.4 })
    }
  }
  const celebrityTabs = (['cinema', 'music'] as const).filter(id => runtime?.[id]?.enabled && !closed.has(id))
  if (!closed.has('celebrities') && celebrityTabs.length) {
    for (const path of ['/celebrities', ...celebrityTabs.map(id => CELEBRITY_DIRECTORY_TABS[id])]) {
      entries.push({ url: base + path, section: 'section-directory', changeFrequency: 'weekly', priority: 0.6 })
    }
  }
  const limitedPaths = MAINTENANCE_SECTIONS.filter(section => closed.has(section.plugin)).flatMap(section => bases[section.id])
  const open = (entry: MetadataRoute.Sitemap[number]) => { try { const path = new URL(entry.url).pathname; return !(runtime && pathDisabled(path, runtime)) && !(maintenance && pathClosed(path, maintenance, bases)) && !limitedPaths.some(base => path === base || path.startsWith(base + '/')) } catch { return false } }
  return { base, aliases, sources: entries.filter(open).map(publish) }
}

/** Static storefront routes + every published CMS document. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const cloudOrigin = await cloudRequestOrigin((await headers()).get('host'))
  if (cloudOrigin) return []
  const { base, aliases, sources } = await publicSitemapSources()
  const origin = new URL(base).origin
  const original = sources.map(({ section: _section, ...entry }) => entry)
  const existing = new Set(original.map(entry => entry.url))
  for (const url of (await publicCloudCanonicalUrls()).values()) {
    if (new URL(url).origin === origin && !existing.has(url)) original.push({ url })
  }
  const [localized, magazinePaths, homePaths] = await Promise.all([listLocalizedPublications(undefined, undefined, 4000), publishedIndexes(true), publishedIndexes()])
  const pairs = new Map<string, Record<string, string>>()
  const absolute = (path: string) => new URL(path, base).href
  const blog = absolute(toPublicPath('/blog', aliases))
  const homes = Object.fromEntries(Object.entries(homePaths).map(([locale, path]) => [locale, absolute(path)]))
  const magazines = Object.fromEntries(Object.entries(magazinePaths).map(([locale, path]) => [locale, absolute(path)]))
  for (const entry of localized) {
    const key = absolute(entry.defaultPath)
    pairs.set(key, { ...pairs.get(key), [entry.locale]: absolute(entry.path) })
  }
  const alternatesFor = (path: string) => {
    const canonical = absolute(path)
    const languages = canonical === absolute('/') || Object.values(homes).includes(canonical)
      ? publicationAlternates(absolute('/'), homes)
      : canonical === blog || Object.values(magazines).includes(canonical)
        ? publicationAlternates(blog, magazines) : publicationAlternates(canonical, pairs.get(canonical) || {})
    return languages ? { languages } : undefined
  }
  for (const locale of translatedLocales) {
    if (homes[locale]) original.push({ url: homes[locale] })
    if (magazines[locale]) original.push({ url: magazines[locale] })
  }
  return [
    ...original.map(entry => {
      const alternates = alternatesFor(entry.url)
      return alternates ? { ...entry, alternates } : entry
    }),
    ...localized.map(entry => ({ url: absolute(entry.path), lastModified: entry.updatedAt, alternates: alternatesFor(entry.defaultPath) })),
  ]
}
