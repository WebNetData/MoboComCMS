import { DomUtils, parseDocument } from 'htmlparser2'
import { publicationBodyLinks } from '@/modules/site/server/publication-checklist'
import { localizedRequest, isTranslationLocale } from '@/modules/content/domain/publication-locales'
import { isCelebrityDirectoryTab } from '@/modules/celebrities/domain/celebrities'
import { isCommunityTagPath } from '@/modules/community/domain/community'
import { isCanonicalListingPath, validMarkupPath } from '@/modules/seo/domain/edition-audit'
import { publicRouteAliases, publicAliasDecision, type loadRoutingState } from '@/modules/site/server/routes'
import { matchPermalink, permalinkPath } from '@/shared/routing/permalinks'
import { normalizePersian } from '@/shared/text/persian'
import { readSeoHtml } from '@/modules/seo/domain/edition-markup'
import { CLOUD_ENTRIES } from '@/modules/site/domain/section-hosts'
import { cloudEntryCanonicalTargets } from '@/modules/site/server/cloud-urls'
import { listPublishedSections } from '@/modules/site/server/theme-templates'
import { MAX_DEPTH, TAXONOMY_INFO } from '@/modules/taxonomy/domain/taxonomy'
import { publicProbePath, readPublicSeoDocument } from './public-probe'

type Routing = Awaited<ReturnType<typeof loadRoutingState>>
type Source = { kind: string; path: string; title: string; content: string; renderedLinks?: string[]; bounded?: boolean; postNumber?: number }
type LinkSource = { kind: string; path: string; title: string; posts?: Set<number> }
type FindingCode = 'http-missing' | 'http-private' | 'http-unavailable' | 'http-unverified' | 'http-redirect' | 'http-redirect-chain' | 'http-redirect-unresolved'
type Probe = { code?: FindingCode; trail: string[]; status?: number }
const batchSize = 12
const redirectCodes = new Set([301, 302, 303, 307, 308])
const extraDocument = /^\/(?:advertise|copyright|newsletter|forms\/[^/]+|forum\/(?:t|c|g)\/[^/]+|cinema\/(?:calendar|browse|people(?:\/[1-9]\d*)?)|celebrities(?:\/[^/]+)?|studios(?:\/[1-9]\d*)?|collections(?:\/[1-9]\d*)?|cloud\/plans\/[^/]+|games\/(?:calendar|browse|top|franchises|franchise\/[^/]+)|music\/(?:language|albums|artists|browse|playlists|playlist\/[^/]+)|software\/(?:browse|releases)|prompts\/library)$/
const taxonomyBases = Object.values(TAXONOMY_INFO).map(row => row.base)
const cloudEntries = new Set<string>(CLOUD_ENTRIES.map(({ base }) => base))

export function canonicalSeoDocumentPath(path: string, routing: Routing) {
  if (isCelebrityDirectoryTab(path) || isCommunityTagPath(path) || isCanonicalListingPath(path)) return path
  const aliases = publicRouteAliases(routing.aliases)
  let current = path
  for (let hop = 0; hop < 6; hop++) {
    const redirect = publicAliasDecision(current, routing)
    if (redirect?.kind !== 'redirect' || redirect.path === current) break
    current = redirect.path
  }
  const match = matchPermalink(current, routing.permalinks, aliases)
  return match ? permalinkPath(match.kind, match.slug, match, routing.permalinks, aliases) : current
}

export async function publishedStudioPaths() {
  return new Set((await listPublishedSections()).flatMap(page => {
    const slug = page.placement.slug
    return slug ? ['/' + encodeURIComponent(slug)] : []
  }))
}

export function safeDocument(path: string, routing: Routing, studioPaths: ReadonlySet<string> = new Set()) {
  if (!publicProbePath(path)) return false
  const [pathname] = path.split('?')
  const clean = pathname === '/' ? pathname : pathname.replace(/\/$/, '')
  if (studioPaths.has(clean)) return true
  const aliases = publicRouteAliases(routing.aliases)
  if (clean === '/' || Object.entries(aliases).some(([base, alias]) => publicProbePath(base) && clean === alias)) return true
  if (matchPermalink(clean, routing.permalinks, aliases)) return true
  const decision = publicAliasDecision(clean, routing)
  const canonical = decision?.path ?? clean
  const alias = decision?.kind === 'redirect' ? publicAliasDecision(canonical, routing) : null
  const internal = alias?.kind === 'rewrite' ? alias.path : canonical
  if (publicProbePath(canonical) && publicProbePath(internal) && (
    cloudEntries.has(internal) || extraDocument.test(internal) || internal === '/plans'
    || /^\/(?:u\/[a-z0-9_]{3,20}|shop\/[a-z0-9_-]+|ext\/[a-z0-9_-]+\/[a-z0-9_-]+)$/.test(internal)
    || validMarkupPath(internal, 'repository-index') || validMarkupPath(internal, 'repository-package')
    || Boolean(matchPermalink(canonical, routing.permalinks, aliases))
    || taxonomyBases.some(base => internal.startsWith(base + '/') && internal.slice(base.length + 1).split('/').length <= MAX_DEPTH)
  )) return true
  const [, locale, section, slug, ...tail] = clean.split('/')
  if (!isTranslationLocale(locale)) return false
  if (locale === 'en' && section === 'vip' && !slug && !tail.length) return true
  return section === 'forms' && Boolean(slug) && !tail.length ||
    Boolean(localizedRequest(clean) && section !== 'sitemap.xml')
}

export function documentUrl(href: string, sourcePath: string, origin: URL, cloudTargets?: ReadonlyMap<string, string>) {
  if (!href.trim() || /^[?#]/.test(href.trim())) return null
  try {
    const url = new URL(href, new URL(sourcePath, origin))
    if (url.username || url.password) return null
    if (url.origin === origin.origin) return url
    const canonical = cloudTargets?.get(url.origin + url.pathname)
    if (!canonical) return null
    const target = new URL(canonical)
    target.search = url.search
    return target.origin === origin.origin ? target : null
  } catch { return null }
}

async function probeDocument(path: string, origin: URL, routing: Routing, signal: AbortSignal, studioPaths: ReadonlySet<string>): Promise<Probe> {
  const trail = [path]
  const probeSignal = AbortSignal.any([signal, AbortSignal.timeout(5_000)])
  try {
    for (let hop = 0; hop < 6; hop++) {
      const current = trail[trail.length - 1]
      const response = await readPublicSeoDocument(current, origin, { signal: probeSignal })
      const status = response.status
      if (redirectCodes.has(status)) {
        await response.body?.cancel()
        const location = response.headers.get('location')
        const destination = location && documentUrl(location, current, origin)
        const path = destination && destination.pathname + destination.search
        if (!path || !safeDocument(path, routing, studioPaths) || trail.includes(path) || hop === 5) {
          return { code: 'http-redirect-unresolved', trail, status }
        }
        trail.push(path)
        continue
      }
      if (response.ok && response.headers.get('content-type')?.toLowerCase().startsWith('text/html')) {
        const html = await readSeoHtml(response)
        if (html === null) return { code: 'http-unverified', trail, status }
        const missing = DomUtils.getElementsByTagName('span', parseDocument(html).children, true)
          .some(node => Object.hasOwn(node.attribs, 'data-mobocom-missing-page'))
        if (missing) return { code: 'http-missing', trail, status }
        return { ...(trail.length > 1 && { code: trail.length > 2 ? 'http-redirect-chain' : 'http-redirect' }), trail, status }
      }
      await response.body?.cancel()
      return { code: status === 404 || status === 410 ? 'http-missing' : status === 401 || status === 403 ? 'http-private'
        : status >= 500 || status === 429 ? 'http-unavailable' : 'http-unverified', trail, status }
    }
  } catch { signal.throwIfAborted() }
  return { code: 'http-unavailable', trail }
}

export async function inspectHttpLinks(sources: Source[], origin: URL, routing: Routing, filters: URLSearchParams, signal: AbortSignal) {
  const studioPaths = await publishedStudioPaths()
  const key = (value: string) => {
    try { return normalizePersian(decodeURIComponent(value)).toLowerCase() } catch { return normalizePersian(value).toLowerCase() }
  }
  const query = key((filters.get('q') ?? '').trim().slice(0, 120))
  const cloudTargets = sources.some(source => source.kind === 'cloud-entry') ? await cloudEntryCanonicalTargets() : undefined
  const destinations = new Map<string, Map<string, LinkSource>>()
  let skipped = 0
  for (const source of sources) {
    for (const href of source.renderedLinks ?? publicationBodyLinks(source.content)) {
      const url = documentUrl(href, source.path, origin, source.kind === 'cloud-entry' ? cloudTargets : undefined)
      if (!url) continue
      const path = url.pathname + url.search
      if (query && ![source.title, source.path, path].some(value => key(value).includes(query))) continue
      if (!safeDocument(path, routing, studioPaths)) { skipped++; continue }
      const incoming = destinations.get(path) ?? new Map<string, LinkSource>()
      const sourceKey = `${source.kind}:${source.path}`
      const row = incoming.get(sourceKey) ?? { kind: source.kind, path: source.path, title: source.title }
      if (source.postNumber !== undefined && source.postNumber > 0) (row.posts ??= new Set()).add(source.postNumber)
      incoming.set(sourceKey, row)
      destinations.set(path, incoming)
    }
  }
  const offsetText = filters.get('httpOffset') ?? ''
  const offset = /^\d{1,5}$/.test(offsetText) ? Math.min(Number(offsetText), destinations.size) : 0
  const batch = [...destinations].sort(([left], [right]) => left.localeCompare(right)).slice(offset, offset + batchSize)
  const findings = []
  for (let cursor = 0; cursor < batch.length; cursor += 2) {
    signal.throwIfAborted()
    const results = await Promise.all(batch.slice(cursor, cursor + 2).map(async ([path, incoming]) => ({ path, incoming, result: await probeDocument(path, origin, routing, signal, studioPaths) })))
    for (const { path, incoming, result } of results) {
      if (!result.code) continue
      for (const source of incoming.values()) findings.push({ kind: source.kind, title: source.title, path: source.path,
        severity: 'warning' as const, code: result.code, target: path, trail: result.trail, status: result.status,
        ...(source.posts && { posts: [...source.posts].sort((a, b) => a - b) }) })
    }
  }
  return { findings, httpCoverage: { checked: batch.length, skipped, offset, total: destinations.size,
    ...(sources.some(source => source.bounded) && { boundedSources: sources.filter(source => source.bounded).length }),
    nextOffset: offset + batch.length < destinations.size ? offset + batch.length : null } }
}
