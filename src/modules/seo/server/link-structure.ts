import { db } from '@/platform/database/prisma'
import { isTranslationLocale, localizedPath } from '@/modules/content/domain/publication-locales'
import { isCelebrityDirectoryTab } from '@/modules/celebrities/domain/celebrities'
import { isCommunityTagPath } from '@/modules/community/domain/community'
import { siteEditions } from '@/modules/content/server/translations/editions'
import { readLocalizedPublication } from '@/modules/content/server/translations/public'
import { isCanonicalListingPath, localizedLinkSections, nativeLinkSections } from '@/modules/seo/domain/edition-audit'
import { cloudEntryCanonicalTargets } from '@/modules/site/server/cloud-urls'
import { loadRoutingState, publicAliasDecision } from '@/modules/site/server/routes'
import { toPublicPath } from '@/platform/routing/aliases'
import { siteBase } from '@/modules/site/server/seo'
import { renderedSeoLinks } from '@/modules/seo/domain/rendered-links'
import { parseDocument } from 'htmlparser2'
import { readEditionLinkSources, readPublicLinkDocument } from './link-edition-sources'
import { canonicalSeoDocumentPath, documentUrl, publishedStudioPaths, safeDocument } from './link-http-audit'

type Routing = Awaited<ReturnType<typeof loadRoutingState>>
type IncomingSource = { path: string; title: string; via: string[]; posts?: number[] }

function readCursor(value: string | null) {
  return value && /^\d{1,10}$/.test(value) && Number(value) <= 2_147_483_647 ? Number(value) : 0
}

function documentPath(url: URL, routing: Routing, studioPaths: ReadonlySet<string>) {
  const clean = url.pathname.replace(/\/$/, '') || '/'
  if (!safeDocument(clean, routing, studioPaths)) return null
  if (url.search) {
    const path = url.pathname + url.search
    if (isCelebrityDirectoryTab(path) || isCommunityTagPath(path) || isCanonicalListingPath(path)) return path
    if (clean === '/celebrities' || clean === '/feed' || clean === toPublicPath('/feed')) return null
  }
  return clean.split('/').map(segment => encodeURIComponent(decodeURIComponent(segment))).join('/')
}

async function selectedPaths(path: string, routing: Routing) {
  const [, locale, section, slug, extra] = path.split('/')
  if (isTranslationLocale(locale) && (section === 'p' || section === 'blog') && slug && !extra) {
    const kind = section === 'p' ? 'pages' : 'posts'
    const entry = await readLocalizedPublication(kind, locale, decodeURIComponent(slug))
    if (entry) {
      const historical = await db.contentTranslationPath.findMany({
        where: { translationId: entry.id, kind, locale }, select: { slug: true },
      })
      return { path: entry.path, aliases: new Set(historical.map(row => localizedPath(locale, kind, row.slug))) }
    }
  }
  return { path: canonicalSeoDocumentPath(path, routing), aliases: new Set<string>() }
}

export async function runSeoLinkStructure(filters: URLSearchParams, signal?: AbortSignal) {
  const [{ codes: linkLocales }, routing, base, studioPaths] = await Promise.all([siteEditions(), loadRoutingState(), siteBase(), publishedStudioPaths()])
  const lang = filters.get('lang') || 'fa'
  const locale = lang === 'fa' ? lang : linkLocales.find(value => value === lang)
  const sectionName = filters.get('kind') || 'page'
  const section = (locale === 'fa' ? nativeLinkSections : localizedLinkSections).find(value => value === sectionName)
  if (!locale || !section) return { linkLocales, localizedUnavailable: true }
  const input = (filters.get('linkPath') || '').trim()
  if (!input) return { linkLocales }
  const origin = new URL(base)
  const url = input.length <= 512 && documentUrl(input, '/', origin)
  const path = url ? url.pathname + url.search : ''
  const requested = url && !url.hash
    && (!url.search || isCelebrityDirectoryTab(path) || isCommunityTagPath(path) || isCanonicalListingPath(path))
    && documentPath(url, routing, studioPaths)
  if (!requested || !input.startsWith('/') || input.startsWith('//')) return { linkLocales, invalidLinkPath: true }

  const selected = await selectedPaths(requested, routing)
  if (!safeDocument(selected.path, routing, studioPaths)) return { linkLocales, invalidLinkPath: true }
  const includeNavigation = filters.get('includeNavigation') === '1'
  const timeout = AbortSignal.timeout(45_000)
  const scanSignal = signal ? AbortSignal.any([signal, timeout]) : timeout
  const target = await readPublicLinkDocument(selected.path, origin, scanSignal, includeNavigation)
  if (!target) return { linkLocales, linkPathUnavailable: true }

  const offset = readCursor(filters.get('sourceBefore'))
  const { forumUnavailable, mediaUnavailable, sources, unavailable, next } =
    await readEditionLinkSources(locale, section, offset, origin, scanSignal, { routing, includeNavigation })
  if (forumUnavailable) return { linkLocales, forumUnavailable }
  if (mediaUnavailable) return { linkLocales, mediaUnavailable }
  const cloudTargets = section === 'cloud-entry' ? await cloudEntryCanonicalTargets() : undefined
  const resolve = (href: string, source: string, useCloudTargets = false) => {
    const link = documentUrl(href, source, origin, useCloudTargets ? cloudTargets : undefined)
    return link ? documentPath(link, routing, studioPaths) : null
  }
  const pointsToSelected = (path: string) => path === selected.path || selected.aliases.has(path) || canonicalSeoDocumentPath(path, routing) === selected.path
  const outgoing = new Set<string>()
  for (const href of target.renderedLinks) {
    const path = resolve(href, target.path)
    if (path && !pointsToSelected(path)) outgoing.add(path)
  }
  const route = publicAliasDecision(selected.path, routing)
  const internal = route?.kind === 'rewrite' ? route.path : selected.path
  const topic = /^\/forum\/t\/([1-9]\d{0,9})$/.exec(internal)
  let topicWindow: { next: number | null; inspected: number; outgoing: string[]; bounded: boolean } | undefined
  if (topic && Number(topic[1]) <= 2_147_483_647) {
    const { readPublicForumTopicSeoWindow } = await import('@/modules/forum/server/seo-sources')
    const { sources: posts, next } = await readPublicForumTopicSeoWindow(Number(topic[1]), readCursor(filters.get('targetBefore')), scanSignal)
    const links = new Set<string>()
    let bounded = false
    for (const post of posts) {
      const body = renderedSeoLinks([], parseDocument(post.content).children, false)
      bounded ||= body.bounded
      for (const href of body.renderedLinks) {
        const path = resolve(href, target.path)
        if (path && !pointsToSelected(path)) links.add(path)
      }
    }
    topicWindow = { next, inspected: posts.length, outgoing: [...links].sort(), bounded }
  }
  const incoming = new Map<string, IncomingSource>()
  for (const source of sources) {
    if (pointsToSelected(source.path)) continue
    const via = source.renderedLinks.map(href => resolve(href, source.path, section === 'cloud-entry'))
      .filter((path): path is string => path !== null && pointsToSelected(path))
    if (!via.length) continue
    const row = incoming.get(source.path) ?? { path: source.path, title: source.title, via: [] }
    row.via = [...new Set([...row.via, ...via])]
    if ('postNumber' in source && typeof source.postNumber === 'number' && source.postNumber > 0) {
      (row.posts ??= []).push(source.postNumber)
    }
    incoming.set(source.path, row)
  }
  return { linkLocales, editionWindow: { next, unavailable, native: locale === 'fa' },
    linkStructure: { path: target.path, title: target.title, incoming: [...incoming.values()], outgoing: [...outgoing].sort(),
      inspected: sources.length, bounded: target.bounded || sources.some(source => source.bounded), ...(topicWindow && { topicWindow }) } }
}
