import { db } from '@/platform/database/prisma'
import { livePostWhere } from '@/modules/journal/domain/journal'
import { journalTranslationsOpen, publicPostFields, translationSourceIsPublic } from '@/modules/content/server/translations/source'
import { inspectInboundEditionLinks, inspectInboundPageLinks, publicationChecklist } from '@/modules/site/server/publication-checklist'
import { flattenMenu, localizeMenu } from '@/modules/site/config/menus'
import { getPublicSiteConfig } from '@/modules/site/config/store'
import { siteBase } from '@/modules/site/server/seo'
import { normalizePersian } from '@/shared/text/persian'
import type { AuditIssue } from '@/modules/seo/domain/seo'
import { comparePublishedBodies } from './duplicate-body-audit'
import { isModuleEnabled } from '@/extensions/server/modules'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'
import { publicProductWhere } from '@/modules/catalog/domain/product-publication'
import { loadRoutingState, publicRouteAliases } from '@/modules/site/server/routes'
import { permalinkPath } from '@/shared/routing/permalinks'
import { inspectHttpLinks } from './link-http-audit'
import { publicDirectoryInboundBatches, readEditionHomepageLinks, readEditionLinkSources } from './link-edition-sources'
import { publishedCatalogAuditWindow } from './link-catalog-sources'
import { catalogType } from '@/modules/content/server/translations/catalog'
import { nativeCatalogAuditKind } from '@/modules/seo/domain/native-catalog-audit'
import { nativeCatalogAuditBatches, nativeCatalogAuditWindow } from './native-catalog-sources'
import { publicEditorialMediaBatches } from './media-editorial-sources'
import { publishedFormSeoWindow } from '@/modules/forms/server/seo-text'
import { localizedPath, type TranslationLocale } from '@/modules/content/domain/publication-locales'
import { localizedLinkSections, nativeLinkSections } from '@/modules/seo/domain/edition-audit'
import { siteEditions } from '@/modules/content/server/translations/editions'
import { publishedDocumentWindow } from '@/modules/content/server/translations/public'
import { publicBlocksHtml } from '@/modules/editor/server/documents'
import { formShortcodes } from '@/modules/forms/domain/embed'

const sampleLimit = 60
const pageSize = 30
const sourceKinds = ['page', 'post', 'product'] as const
type SourceKind = typeof sourceKinds[number]
type Source = { id: number; slug: string; title: string; content: string; kind: SourceKind; path: string; publishedAt: Date; showInNav?: boolean }
type Routing = Awaited<ReturnType<typeof loadRoutingState>>

function sourceBefore(filters: URLSearchParams) {
  const raw = filters.get('sourceBefore') ?? ''
  const id = Number(raw)
  return /^\d{1,10}$/.test(raw) && id > 0 && id <= 2_147_483_647 ? id : null
}

async function openSourceKinds(kinds: readonly SourceKind[]) {
  const [journal, store, closed] = await Promise.all([
    kinds.includes('post') && journalTranslationsOpen(),
    kinds.includes('product') && isModuleEnabled('store'),
    kinds.includes('product') ? closedSectionPlugins() : new Set<string>(),
  ])
  return kinds.filter(kind => kind === 'page' || (kind === 'post' ? journal : store && !closed.has('store')))
}

async function readSourceWindow(kind: SourceKind, now: Date, routing: Routing, before: number | null) {
  const selection = { id: true, slug: true, title: true, content: true }
  const bounded = { orderBy: { id: 'desc' as const }, take: sampleLimit + 1 }
  const aliases = publicRouteAliases(routing.aliases)
  const range = before === null ? {} : { id: { lt: before } }
  const source = (row: Omit<Source, 'kind' | 'path' | 'publishedAt'>): Source => ({
    ...row, kind, path: permalinkPath(kind, row.slug, {}, routing.permalinks, aliases), publishedAt: now,
  })
  const window = (rows: { id: number }[], sources: Source[]) => ({
    kind, sources, nextBefore: rows.length > sampleLimit ? rows[sampleLimit - 1].id : null,
  })
  if (kind === 'page') {
    const rows = await db.page.findMany({ ...bounded, select: { ...selection, showInNav: true }, where: { ...range, status: 'PUBLISHED' } })
    return window(rows, rows.slice(0, sampleLimit).map(source))
  }
  if (kind === 'post') {
    const rows = await db.post.findMany({ ...bounded, select: { ...selection, ...publicPostFields },
      where: { ...range, ...livePostWhere(now), access: 'PUBLIC' } })
    const visible = await Promise.all(rows.slice(0, sampleLimit).map(async row => await translationSourceIsPublic(row) ? source(row) : null))
    return window(rows, visible.filter(row => row !== null))
  }
  const rows = await db.product.findMany({ ...bounded, select: { id: true, slug: true, name: true, description: true },
    where: { ...range, ...publicProductWhere, access: 'PUBLIC' } })
  return window(rows, rows.slice(0, sampleLimit).map(({ id, slug, name, description }) => source({ id, slug, title: name, content: description })))
}

async function readSources(kinds: readonly SourceKind[], now: Date, routing: Routing, before: number | null = null) {
  const open = await openSourceKinds(kinds)
  const windows = await Promise.all(open.map(kind => readSourceWindow(kind, now, routing, before)))
  return {
    windows,
    bodies: windows.flatMap(window => window.sources),
    limitedSections: windows.filter(window => window.nextBefore !== null).map(window => window.kind),
    inspected: windows.reduce((total, window) => total + window.sources.length, 0),
  }
}

type Issue = AuditIssue & { targets?: string[]; redirects?: string[][] }
const inspectedLinkCodes = new Set(['link-missing', 'link-private', 'body-bounded', 'link-redirect', 'link-redirect-chain'])

export async function runSeoLinkAudit(filters: URLSearchParams, now = new Date(), signal?: AbortSignal) {
  const [routing, { codes: linkLocales }] = await Promise.all([loadRoutingState(), siteEditions()])
  const kind = filters.get('kind')
  const lang = filters.get('lang') || 'fa'
  const sections = lang === 'fa' ? nativeLinkSections : localizedLinkSections
  const section = sections.find(value => value === (kind || 'page'))
  const includeNavigation = filters.get('includeNavigation') === '1' && (lang !== 'fa' || filters.get('http') === '1')
  const nativeRendered = filters.get('http') === '1' && section && !sourceKinds.some(value => value === section)
  if (lang !== 'fa' || nativeRendered || includeNavigation) {
    const locale = lang === 'fa' ? lang : linkLocales.find(value => value === lang)
    const empty = { inspected: 0, limitedSections: [] }
    if (!section || !locale) return { ...pageIssuesFor([], filters, empty), linkLocales, localizedUnavailable: true }
    const origin = new URL(await siteBase())
    const deadline = AbortSignal.timeout(55_000)
    const scanSignal = signal ? AbortSignal.any([signal, deadline]) : deadline
    const { sources, unavailable, next, mediaUnavailable, forumUnavailable } = await readEditionLinkSources(locale, section, sourceBefore(filters) ?? 0, origin, scanSignal, { routing, includeNavigation, now })
    if (mediaUnavailable || forumUnavailable) return { ...pageIssuesFor([], filters, empty), linkLocales, mediaUnavailable, forumUnavailable }
    const result = await inspectHttpLinks(sources, origin, routing, filters, scanSignal)
    return { ...pageIssuesFor(result.findings, filters, { ...empty, inspected: sources.length }), linkLocales,
      editionWindow: { next, unavailable, native: locale === 'fa' }, httpCoverage: result.httpCoverage }
  }
  const kinds = kind ? sourceKinds.filter(value => value === kind) : sourceKinds
  const sources = await readSources(kinds, now, routing, kind ? sourceBefore(filters) : null)
  const sourceWindows = sources.windows.map(({ kind, nextBefore }) => ({ kind, nextBefore }))
  if (filters.get('http') === '1') {
    const deadline = AbortSignal.timeout(35_000)
    const result = await inspectHttpLinks(sources.bodies, new URL(await siteBase()), routing, filters,
      signal ? AbortSignal.any([signal, deadline]) : deadline)
    return { ...pageIssuesFor(result.findings, filters, sources), sourceWindows, linkLocales, httpCoverage: result.httpCoverage }
  }
  const scan = async (sources: Source[]) => {
    const publications = sources.map(source => ({ ...source, cover: '', excerpt: '' }))
    const checklist = await publicationChecklist(publications, { linkTargets: true, routing: routing.revision ? routing : undefined })
    return publications.flatMap(source => {
      const results = checklist.get(source.id) ?? []
      return results.flatMap((issue): Issue[] => {
        if (!inspectedLinkCodes.has(issue.key)) return []
        return [{ severity: 'warning', code: issue.key, kind: source.kind, title: source.title, path: source.path,
          targets: issue.targets, ...(issue.redirects && { redirects: issue.redirects }) }]
      })
    })
  }
  // Each content table has its own ID space.
  const findings = await Promise.all(sources.windows.map(window => scan(window.sources)))
  return { ...pageIssuesFor(findings.flat(), filters, sources),
    sourceWindows, linkLocales,
    ...(!routing.revision && { routeAuditUnavailable: true }) }
}

export async function runSeoDuplicateBodyAudit(filters: URLSearchParams, now = new Date(), signal?: AbortSignal) {
  const kind = filters.get('kind')
  const lang = filters.get('lang') || 'fa'
  const { codes: linkLocales } = await siteEditions()
  const unavailableForms = new Set<string>()
  const readForms = async (locale: TranslationLocale | null, after: number) => {
    const window = await publishedFormSeoWindow(locale, after, signal)
    for (const path of window.unavailable) unavailableForms.add(path)
    return { bodies: window.sources, next: window.next }
  }
  async function* formBatches(locale: TranslationLocale | null) {
    let after: number | null = 0
    while (after !== null) {
      const window = await readForms(locale, after)
      yield window.bodies
      after = window.next
    }
  }
  if (lang !== 'fa') {
    const locale = linkLocales.find(value => value === lang)
    const publicationKind = kind === 'page' ? 'pages' : kind === 'post' ? 'posts' : undefined
    const catalogKind = catalogType(kind) ? kind : undefined
    if (!locale || (kind && kind !== 'form' && !publicationKind && !catalogKind)) {
      return { ...pageIssuesFor([], filters, { inspected: 0, limitedSections: [] }), linkLocales, localizedUnavailable: true }
    }
    const windowSize = 24
    const catalogLocales = [locale]
    const readDocuments = async (after: number, kind?: typeof publicationKind) => {
      signal?.throwIfAborted()
      const { entries, next } = await publishedDocumentWindow(after, windowSize, { locale, kind })
      const bodies = await Promise.all(entries.map(async entry => {
        signal?.throwIfAborted()
        const content = await publicBlocksHtml({ id: entry.id, editorFormat: 'blocks-v1', contentDocument: entry.document })
        return { title: entry.title, path: entry.path, kind: entry.kind === 'pages' ? 'page' : 'post', content: content ?? '' }
      }))
      return { bodies, next }
    }
    const cursor = sourceBefore(filters) ?? 0
    const sources = kind === 'form' ? await readForms(locale, cursor) : catalogKind
      ? await publishedCatalogAuditWindow(catalogLocales, { type: catalogKind, itemId: cursor, locale }, signal, { includeText: true, kind: catalogKind })
        .then(({ sources, next }) => ({ bodies: sources, next: next?.itemId ?? null }))
      : await readDocuments(cursor, publicationKind)
    async function* comparisonBatches() {
      let after: number | null = 0
      while (after !== null) {
        const window = await readDocuments(after)
        yield window.bodies
        after = window.next
      }
      let catalogCursor: Awaited<ReturnType<typeof publishedCatalogAuditWindow>>['next'] = null
      do {
        const window = await publishedCatalogAuditWindow(catalogLocales, catalogCursor, signal, { includeText: true })
        yield window.sources
        catalogCursor = window.next
      } while (catalogCursor)
      yield* formBatches(catalogLocales[0])
    }
    const { findings, compared, boundedBodies } = await comparePublishedBodies(sources.bodies, comparisonBatches())
    return { ...pageIssuesFor(findings, filters, { inspected: sources.bodies.length, limitedSections: [] }), compared, boundedBodies, linkLocales,
      unavailableBodies: unavailableForms.size, editionWindow: { next: sources.next, unavailable: [], native: false } }
  }
  const [routing, kinds] = await Promise.all([loadRoutingState(), openSourceKinds(['page', 'post'])])
  async function* comparisonBatches() {
    for (const section of kinds) {
      let before: number | null = null
      do {
        signal?.throwIfAborted()
        const window = await readSourceWindow(section, now, routing, before)
        yield window.sources
        before = window.nextBefore
      } while (before !== null)
    }
    yield* nativeCatalogAuditBatches(signal)
    yield* formBatches(null)
  }
  if (kind === 'form' || nativeCatalogAuditKind(kind)) {
    const cursor = sourceBefore(filters) ?? 0
    const sources = kind === 'form' ? await readForms(null, cursor) : await nativeCatalogAuditWindow(kind, cursor, signal)
      .then(({ sources, next }) => ({ bodies: sources, next }))
    const { findings, compared, boundedBodies } = await comparePublishedBodies(sources.bodies, comparisonBatches())
    return { ...pageIssuesFor(findings, filters, { inspected: sources.bodies.length, limitedSections: [] }), compared, boundedBodies, linkLocales,
      unavailableBodies: unavailableForms.size, editionWindow: { next: sources.next, unavailable: [], native: true } }
  }
  const sources = await readSources(kind ? kinds.filter(value => value === kind) : kinds, now, routing, kind ? sourceBefore(filters) : null)
  const { findings, compared, boundedBodies } = await comparePublishedBodies(sources.bodies, comparisonBatches())
  return { ...pageIssuesFor(findings, filters, sources), boundedBodies, compared, linkLocales, unavailableBodies: unavailableForms.size,
    sourceWindows: sources.windows.map(({ kind, nextBefore }) => ({ kind, nextBefore })) }
}

export async function runSeoOrphanPageAudit(filters: URLSearchParams, now = new Date(), signal?: AbortSignal) {
  const [routing, { codes: linkLocales }] = await Promise.all([loadRoutingState(), siteEditions()])
  const lang = filters.get('lang') || 'fa'
  const locale = linkLocales.find(value => value === lang)
  const empty = { inspected: 0, limitedSections: [] }
  if (lang !== 'fa' && !locale) return { ...pageIssuesFor([], filters, empty), linkLocales, localizedUnavailable: true }
  const cursor = sourceBefore(filters)
  const [original, translated, kinds, site, base] = await Promise.all([
    locale ? null : readSourceWindow('page', now, routing, cursor),
    locale ? publishedDocumentWindow(cursor ?? 0, sampleLimit, { locale, kind: 'pages' }) : null,
    openSourceKinds(sourceKinds), locale ? null : getPublicSiteConfig(), siteBase(),
  ])
  const menu = site ? flattenMenu(localizeMenu([
    ...site.navigation, ...site.footer, ...(site.footerExplore ?? []), ...(site.footerAccount ?? []),
  ], 'fa')).map(link => link.href) : []
  const origin = new URL(base)
  const routes = routing.revision ? routing : undefined
  const incoming = inspectInboundPageLinks([], menu, origin.origin, routes).linkedSlugs
  const candidates = translated ? translated.entries.map(page => ({ title: page.title, path: page.path, key: page.path }))
    : (original?.sources ?? []).filter(page => (!page.showInNav || site?.automaticPageLinks === false) && !incoming.has(page.slug))
      .map(page => ({ title: page.title, path: page.path, key: page.slug }))
  const queriedCandidates = candidates.filter(page => matchesIssueQuery(page.title, page.path, [], filters.get('q') ?? ''))
  const pending = new Set(queriedCandidates.map(page => page.key))
  const sourceWindows = original ? { sourceWindows: [{ kind: original.kind, nextBefore: original.nextBefore }] }
    : { editionWindow: { next: translated?.next ?? null, unavailable: [], native: false } }
  const editionPaths = new Map<string, string>()
  if (locale && translated?.entries.length) {
    const canonicals = new Map(translated.entries.map(entry => [entry.id, entry.path]))
    const paths = await db.contentTranslationPath.findMany({
      where: { kind: 'pages', locale, translationId: { in: [...canonicals.keys()] } }, select: { slug: true, translationId: true },
    })
    for (const path of paths) {
      const canonical = canonicals.get(path.translationId)
      if (canonical) editionPaths.set(localizedPath(locale, 'pages', path.slug), canonical)
    }
  }
  let inspected = 0
  let boundedBodies = 0
  const inspect = (sources: Parameters<typeof inspectInboundPageLinks>[0]) => {
    if (locale) {
      const report = inspectInboundEditionLinks(sources, origin.origin, editionPaths)
      for (const key of report.linkedTargets) pending.delete(key)
      boundedBodies += report.boundedBodies
    } else {
      const report = inspectInboundPageLinks(sources, [], origin.origin, routes)
      for (const key of report.linkedSlugs) pending.delete(key)
      boundedBodies += report.boundedBodies
    }
    inspected += sources.length
  }
  if (locale && pending.size) {
    const deadline = AbortSignal.timeout(5_000)
    const homepage = await readEditionHomepageLinks(locale, origin, signal ? AbortSignal.any([signal, deadline]) : deadline)
      .catch(error => { if (!deadline.aborted) throw error; return null })
    signal?.throwIfAborted()
    if (!homepage || homepage.bounded) {
      return { ...pageIssuesFor([], filters, empty), ...sourceWindows, linkLocales, orphanIndexUnavailable: true }
    }
    inspect([{ ...homepage, kind: 'catalog' }])
  }
  for (const kind of kinds) {
    let before: number | null = null
    while (pending.size) {
      signal?.throwIfAborted()
      const current = await readSourceWindow(kind, now, routing, before)
      inspect(current.sources)
      if (current.nextBefore === null) break
      before = current.nextBefore
    }
  }
  if (pending.size) for await (const sources of nativeCatalogAuditBatches(signal, false)) {
    inspect(sources.map(source => ({ ...source, kind: 'catalog' })))
    if (!pending.size) break
  }
  if (pending.size) for await (const sources of publicEditorialMediaBatches(now, signal)) {
    inspect(sources.map(source => ({ ...source, kind: 'catalog' })))
    if (!pending.size) break
  }
  if (pending.size && await isModuleEnabled('forum') && !(await closedSectionPlugins()).has('forum')) {
    const { publicForumSeoBatches } = await import('@/modules/forum/server/seo-sources')
    for await (const sources of publicForumSeoBatches(signal)) {
      inspect(sources.map(source => ({ ...source, kind: 'catalog' })))
      if (!pending.size) break
    }
  }
  let after = 0
  while (pending.size) {
    signal?.throwIfAborted()
    const window = await publishedDocumentWindow(after, 24)
    for (const entry of window.entries) {
      signal?.throwIfAborted()
      const content = await publicBlocksHtml({ id: entry.id, editorFormat: 'blocks-v1', contentDocument: entry.document })
      inspect([{ path: entry.path, originalPath: entry.defaultPath,
        kind: entry.kind === 'pages' ? 'page' : 'post', content: formShortcodes(content ?? '') }])
      if (!pending.size) break
    }
    if (window.next === null) break
    after = window.next
  }
  if (pending.size) {
    let catalogCursor: Awaited<ReturnType<typeof publishedCatalogAuditWindow>>['next'] = null
    do {
      const current = await publishedCatalogAuditWindow(linkLocales, catalogCursor, signal)
      inspect(current.sources.map(source => ({ ...source, kind: 'catalog' })))
      catalogCursor = current.next
    } while (catalogCursor && pending.size)
  }
  let directoryUnavailable = false
  if (pending.size) {
    const deadline = AbortSignal.timeout(35_000)
    const scanSignal = signal ? AbortSignal.any([signal, deadline]) : deadline
    try {
      for await (const batch of publicDirectoryInboundBatches(origin, linkLocales, scanSignal, locale ? '/' + locale : undefined)) {
        inspect(batch.sources.map(source => ({ ...source, kind: 'catalog' })))
        directoryUnavailable ||= batch.unavailable.length > 0 || batch.sources.some(source => source.bounded)
        if (!pending.size) break
      }
    } catch (error) {
      signal?.throwIfAborted()
      if (!deadline.aborted) throw error
      directoryUnavailable = true
    }
  }
  const findings: Issue[] = directoryUnavailable ? [] : queriedCandidates
    .filter(page => pending.has(page.key))
    .map(({ title, path }) => ({ title, path, kind: 'page', severity: 'warning', code: 'page-inbound-missing' }))
  const kind = filters.get('kind')
  return {
    ...pageIssuesFor(kind && kind !== 'page' ? [] : findings, filters, { inspected, limitedSections: [] }),
    ...sourceWindows,
    boundedBodies, linkLocales,
    ...(directoryUnavailable && pending.size && { orphanIndexUnavailable: true }),
    ...(!locale && !routing.revision && { routeAuditUnavailable: true }),
  }
}

function matchesIssueQuery(title: string, path: string, destinations: string[], input: string) {
  const query = normalizePersian(input.trim().slice(0, 120)).toLowerCase()
  return !query || [title, path, ...destinations].some(value => {
    let searchable = value
    try { searchable = decodeURIComponent(value) } catch { /* Older addresses may contain a literal percent sign. */ }
    return normalizePersian(searchable).toLowerCase().includes(query)
  })
}

function pageIssuesFor<T extends Issue & { target?: string }>(all: T[], filters: URLSearchParams, scope: { limitedSections: string[]; inspected: number }) {
  const issues = all.filter(issue => matchesIssueQuery(issue.title, issue.path,
    [...(issue.target ? [issue.target] : []), ...(issue.targets ?? []), ...(issue.redirects ?? []).flat()], filters.get('q') ?? ''))
  const issuePages = Math.max(1, Math.ceil(issues.length / pageSize))
  const issuePage = Math.min(issuePages, Math.max(1, Math.floor(Number(filters.get('page')) || 1)))
  return {
    issues: issues.slice((issuePage - 1) * pageSize, issuePage * pageSize), issuePage, issuePages, issueTotal: issues.length,
    limitedSections: scope.limitedSections, inspected: scope.inspected,
  }
}
