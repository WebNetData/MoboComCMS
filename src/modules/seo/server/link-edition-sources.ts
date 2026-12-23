import { DomUtils, parseDocument } from 'htmlparser2'
import { isModuleEnabled } from '@/extensions/server/modules'
import type { TranslationLocale } from '@/modules/content/domain/publication-locales'
import { editionAuditSections, isEditorialLinkSection, isForumLinkSection, isLocalizedIndexSection, isSitemapDirectorySection,
  type EditorialLinkSection, type ForumLinkSection, type ScheduledMarkupSection } from '@/modules/seo/domain/edition-audit'
import { publishedIndexes } from '@/modules/content/server/translations/public'
import { readSeoHtml } from '@/modules/seo/domain/edition-markup'
import { renderedSeoLinks } from '@/modules/seo/domain/rendered-links'
import { publicCloudCanonicalUrls } from '@/modules/site/server/cloud-urls'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'
import type { loadRoutingState } from '@/modules/site/server/routes'
import { originalLinkSourceWindow, originalMarkupPaths, sampleEditionSection } from './edition-audit'
import { readPublicEditorialMediaWindow } from './media-editorial-sources'
import { canonicalSeoDocumentPath } from './link-http-audit'
import { publicProbePath, readPublicSeoDocument } from './public-probe'

const sourceLimit = 6

async function sourceWindow(locale: TranslationLocale | 'fa', section: ScheduledMarkupSection, after: number, origin: URL) {
  if (locale !== 'fa') {
    if (isLocalizedIndexSection(section)) {
      if (after > 0) return { entries: [], next: null }
      const { publicOrigin, nativeDirectories } = await originalMarkupPaths(section)
      const source = nativeDirectories.get(section)?.values().next().value
      if (!source || publicOrigin !== origin.origin) return { entries: [], next: null }
      const published = section === 'membership-index' ? { en: '/en' + source } : await publishedIndexes(section === 'magazine-index')
      const path = (published as Record<string, string>)[locale]
      return { entries: path ? [{ path, title: '' }] : [], next: null }
    }
    const published = editionAuditSections.find(value => value === section)
    return published ? sampleEditionSection(locale, published, after, sourceLimit) : { entries: [], next: null }
  }
  if (section === 'cloud-entry') {
    const canonicals = await publicCloudCanonicalUrls()
    const paths = [...canonicals.values()].map(value => new URL(value))
      .filter(url => url.origin === origin.origin && publicProbePath(url.pathname))
      .map(url => url.pathname)
    const end = after + sourceLimit
    return { entries: paths.slice(after, end).map(path => ({ path, title: '' })), next: paths.length > end ? end : null }
  }
  const direct = await originalLinkSourceWindow(section, after, sourceLimit)
  if (direct) return direct
  const { publicOrigin, bySection, nativeDirectories } = await originalMarkupPaths(section)
  if (publicOrigin !== origin.origin) return { entries: [], next: null }
  const sources = isSitemapDirectorySection(section) ? nativeDirectories.get(section)
    : section === 'collection' || section === 'franchise' ? undefined : bySection.get(section)
  const paths = [...(sources ?? [])].sort()
  const end = after + sourceLimit
  return { entries: paths.slice(after, end).map(path => ({ path, title: '' })), next: paths.length > end ? end : null }
}

/** Read the real index and theme navigation without enumerating the sitemap. */
export function readEditionHomepageLinks(locale: TranslationLocale, origin: URL, signal: AbortSignal) {
  return readRenderedSource({ path: `/${locale}`, title: '' }, locale, 'site-index', origin, signal, true)
}

export function readPublicLinkDocument(path: string, origin: URL, signal: AbortSignal, includeNavigation: boolean) {
  return readRenderedSource({ path, title: '' }, path === '/en' ? 'en' : 'fa', 'site-index', origin, signal, includeNavigation)
}

/** Use one directory inventory for a page-inbound scan, including published language indexes. */
export async function* publicDirectoryInboundBatches(origin: URL, codes: readonly TranslationLocale[], signal: AbortSignal, inspectedIndex?: string) {
  const { publicOrigin, nativeDirectories } = await originalMarkupPaths()
  if (publicOrigin !== origin.origin) {
    yield { sources: [], unavailable: ['/'] }
    return
  }
  const entries = new Map<string, { path: string; title: string; locale: TranslationLocale | 'fa'; section: ScheduledMarkupSection }>()
  const add = (path: string, locale: TranslationLocale | 'fa', section: ScheduledMarkupSection) => {
    if (path !== inspectedIndex) entries.set(path, { path, title: '', locale, section })
  }
  for (const [section, paths] of nativeDirectories) {
    for (const path of paths) add(path, 'fa', section)
    if (!paths.size || !isLocalizedIndexSection(section)) continue
    const translated = section === 'membership-index' ? { en: '/en' + paths.values().next().value } : await publishedIndexes(section === 'magazine-index')
    for (const code of codes) {
      const path = (translated as Record<string, string>)[code]
      if (path) add(path, code, section)
    }
  }
  for (const value of (await publicCloudCanonicalUrls()).values()) {
    const url = new URL(value)
    if (url.origin === origin.origin && publicProbePath(url.pathname)) add(url.pathname, 'fa', 'cloud-entry')
  }
  const paths = [...entries.values()]
  for (let offset = 0; offset < paths.length; offset += 4) {
    signal.throwIfAborted()
    const batch = paths.slice(offset, offset + 4)
    const results = await Promise.all(batch.map(entry => readRenderedSource(entry, entry.locale, entry.section, origin, signal, true)))
    yield { sources: results.flatMap(row => row ? [row] : []), unavailable: batch.filter((_, index) => !results[index]).map(row => row.path) }
  }
}

async function readRenderedSource(entry: { path: string; title: string }, locale: TranslationLocale | 'fa',
  section: ScheduledMarkupSection, origin: URL, signal: AbortSignal, includeNavigation: boolean) {
  const { path } = entry
  const localeRoot = section === 'site-index' && path === `/${locale}`
  if (!publicProbePath(path) || (locale !== 'fa' && !localeRoot && !path.startsWith(`/${locale}/`))) return null
  try {
    const response = await readPublicSeoDocument(path, origin, { signal })
    if (!response.ok || !response.headers.get('content-type')?.toLowerCase().startsWith('text/html')) {
      await response.body?.cancel()
      return null
    }
    const html = await readSeoHtml(response)
    if (html === null) return null
    const { children } = parseDocument(html)
    if (DomUtils.getElementsByTagName('span', children, true).some(node => Object.hasOwn(node.attribs, 'data-mobocom-missing-page'))) return null
    const main = DomUtils.getElementsByTagName('main', children, true, 1)[0]
    const body = locale === 'fa' || section === 'form' || isLocalizedIndexSection(section) || !main ? main : DomUtils.getElementsByTagName('article', main.children, true, 1)[0]
    if (!body) return null
    const heading = DomUtils.getElementsByTagName('h1', body.children, true, 1)[0]
    const title = entry.title || (heading ? DomUtils.textContent(heading).trim().slice(0, 250) : '') || path
    // The English homepage renders published editions beside the themed main.
    const editions = localeRoot && locale === 'en'
      ? DomUtils.getElementsByTagName('section', children, true)
        .find(node => node.attribs['aria-labelledby'] === 'edition-title')
      : undefined
    const bodyNodes = editions ? [...body.children, ...editions.children] : body.children
    return { kind: section, title, path, content: '', ...renderedSeoLinks(children, bodyNodes, includeNavigation) }
  } catch {
    signal.throwIfAborted()
    return null
  }
}

type LinkSourceOptions = { routing: Awaited<ReturnType<typeof loadRoutingState>>; includeNavigation?: boolean; now?: Date }

export async function readEditionLinkSources(locale: TranslationLocale | 'fa', section: ScheduledMarkupSection | EditorialLinkSection | ForumLinkSection,
  after: number, origin: URL, signal: AbortSignal, { routing, includeNavigation = false, now = new Date() }: LinkSourceOptions) {
  const bodySource = ({ path, title, content, postNumber }: { path: string; title: string; content: string; postNumber?: number }) => ({
    kind: section, path: canonicalSeoDocumentPath(path, routing), title, content, postNumber,
    ...renderedSeoLinks([], parseDocument(content).children, false),
  })
  if (isForumLinkSection(section)) {
    if (locale !== 'fa' || !await isModuleEnabled('forum') || (await closedSectionPlugins()).has('forum')) {
      return { sources: [], unavailable: [], next: null, forumUnavailable: true }
    }
    const { readPublicForumSeoWindow } = await import('@/modules/forum/server/seo-sources')
    const { sources, next } = await readPublicForumSeoWindow(section === 'forum-posts' ? 'posts' : 'groups', after, signal)
    return { sources: sources.map(bodySource), unavailable: [], next }
  }
  if (isEditorialLinkSection(section)) {
    const window = locale === 'fa' ? await readPublicEditorialMediaWindow(section, now, after, signal) : null
    if (!window) return { sources: [], unavailable: [], next: null, mediaUnavailable: true }
    return { sources: window.sources.map(bodySource), unavailable: [], next: window.next }
  }
  const { entries, next } = await sourceWindow(locale, section, after, origin)
  const sources = []
  const unavailable: string[] = []
  for (let offset = 0; offset < entries.length; offset += 2) {
    signal.throwIfAborted()
    const batch = await Promise.all(entries.slice(offset, offset + 2)
      .map(entry => readRenderedSource(entry, locale, section, origin, signal, includeNavigation)))
    for (const [index, source] of batch.entries()) {
      if (source) sources.push(source)
      else unavailable.push(entries[offset + index].path)
    }
  }
  return { sources, unavailable, next }
}
