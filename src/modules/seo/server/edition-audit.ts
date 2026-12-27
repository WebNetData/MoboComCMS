import { nextDocumentSitemapId, publishedIndexes, publishedRedirectPaths, sampleDocumentSitemapRows } from '@/modules/content/server/translations/public'
import { nextCatalogSitemapId, sampleCatalogSitemapRows } from '@/modules/content/server/translations/catalog-sitemap'
import { nextFormSitemapId, nextOriginalFormSitemapRow, sampleFormSitemapRows } from '@/modules/forms/server/localization-sitemap'
import { nextBusinessSitemapRow } from '@/modules/businesses/server/businesses'
import { siteEditions } from '@/modules/content/server/translations/editions'
import { publicCatalogPage, publicItemTypes } from '@/modules/content/server/registry'
import { nextPublicCollectionForMarkup } from '@/modules/content/server/collections'
import { publicRepositorySeoRows } from '@/modules/repository/server/vendor'
import { nextPublicFranchiseForMarkup } from '@/modules/games/server/portal'
import { nextPublicProfileSitemapRow, publicProfileSitemapRows } from '@/modules/celebrities/server/celebrities'
import type { TranslationLocale } from '@/modules/content/domain/publication-locales'
import { auditEditionPaths, editionAuditSampleSize as sampleSize, editionAuditSections, isSitemapDirectorySection, validEditionAuditPath, validMarkupPath, type EditionAudit, type EditionAuditSection, type EditionMarkupSample, type ScheduledMarkupSection, type SitemapDirectorySection } from '@/modules/seo/domain/edition-audit'
import { auditContent } from '@/modules/seo/domain/seo'
import { toPublicPath } from '@/platform/routing/aliases'
import { loadRouteAliases } from '@/modules/site/server/routes'
import { publicationAlternates } from '@/modules/content/domain/publication-locales'
import { siteBase } from '@/modules/site/server/seo'
import { publicSitemapSources } from '@/modules/site/server/pages/sitemap'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'
import { publicPlaylistSitemapRows, publicSoftwareReleaseSitemapRows } from '@/modules/media/server/queries'
import { publicStudioReviewSitemapRows } from '@/modules/studios/server/reviews'
import { publicForumProfileSeoRows, publicForumTagSitemapRows } from '@/modules/forum/server/seo-sources'
import { publicEntityArchiveRows } from '@/modules/forum/server/related'
import { publicJournalPagination } from '@/modules/journal/server/seo'
import { publicCommunityProfileSeoRows } from '@/modules/community/server/community'
import { publicShopSeoRows } from '@/modules/marketplace/server/marketplace'

const pageSize = 50
const cursorCatalogSections = ['software', 'game', 'studio', 'title', 'album', 'track', 'thread', 'prompt'] as const
const cursorCatalogSection = (section: ScheduledMarkupSection): section is typeof cursorCatalogSections[number] => cursorCatalogSections.some(kind => kind === section)
const cursorDirectorySections = { form: nextOriginalFormSitemapRow, business: nextBusinessSitemapRow }
const cursorDirectorySection = (section: EditionAuditSection): section is keyof typeof cursorDirectorySections => section === 'form' || section === 'business'
const publicDetailSections = ['software-release', 'music-playlist', 'studio-reviews', 'forum-tag', 'forum-profile', 'forum-related', 'repository-package', 'community-profile', 'seller-shop'] as const
const publicDetailSection = (section: ScheduledMarkupSection): section is typeof publicDetailSections[number] =>
  publicDetailSections.some(value => value === section)
const publicDetailSources = {
  'software-release': { item: 'software', read: (after: number, limit: number) => publicSoftwareReleaseSitemapRows(new Date(), after, limit) },
  'music-playlist': { item: 'track', read: publicPlaylistSitemapRows },
  'studio-reviews': { item: 'studio', read: publicStudioReviewSitemapRows },
  'forum-tag': { item: 'thread', read: publicForumTagSitemapRows },
  'forum-profile': { item: 'thread', read: publicForumProfileSeoRows },
  'community-profile': { item: null, read: publicCommunityProfileSeoRows },
  'seller-shop': { item: null, read: publicShopSeoRows },
  'forum-related': { item: 'thread', read: publicEntityArchiveRows },
  'repository-package': { item: null, read: async (after: number, limit: number) => await publicRepositorySeoRows(after, limit) ?? [] },
} as const

export function sampleEditionSection(locale: TranslationLocale, section: EditionAuditSection, after: number, limit = sampleSize) {
  if (section === 'page' || section === 'post') return sampleDocumentSitemapRows(locale, section === 'page' ? 'pages' : 'posts', limit, after)
  if (section === 'form') return sampleFormSitemapRows(locale, limit, after)
  return sampleCatalogSitemapRows(locale, section, limit, after)
}

function editionSample(section: EditionAuditSection, entry: { path: string; defaultPath: string; title: string; links: Record<string, string> }): EditionMarkupSample | null {
  const alternatePaths = publicationAlternates(toPublicPath(entry.defaultPath), entry.links)
  return alternatePaths ? { section, title: entry.title, path: entry.path, alternatePaths } : null
}

async function checkSection(locale: TranslationLocale, section: EditionAuditSection, after: number, codes: readonly TranslationLocale[], selectEntries: boolean) {
  const sample = await sampleEditionSection(locale, section, after)
  const pathIssues = sample.entries.flatMap(entry =>
    auditEditionPaths({ ...entry, defaultPath: toPublicPath(entry.defaultPath) }, section, locale, codes),
  )
  const contentIssues = auditContent(sample.entries.map(entry => ({
    kind: section,
    path: entry.path,
    title: entry.title,
    description: entry.summary,
    image: section === 'page' || section === 'form' ? undefined : ('cover' in entry ? entry.cover ?? '' : ''),
  })))
  const findings = [...pathIssues, ...contentIssues].map(issue => ({ ...issue, kind: section }))
  const markupSamples = sample.entries.flatMap(entry => {
    const markup = editionSample(section, entry)
    return markup ? [markup] : []
  })
  return {
    findings,
    markupSamples: selectEntries ? markupSamples : markupSamples.slice(0, 1),
    summary: { section, indexable: sample.entries.length, issues: findings.length, next: sample.next },
  }
}

export async function originalMarkupPaths(section?: ScheduledMarkupSection) {
  const { base, sources } = await publicSitemapSources()
  const publicOrigin = new URL(base).origin
  const bySection = new Map<EditionAuditSection, Set<string>>()
  const nativeDirectories = new Map<SitemapDirectorySection, Set<string>>()
  for (const source of sources) {
    if (!source.section || (section && source.section !== section)) continue
    const url = new URL(source.url)
    const path = url.pathname + url.search
    if (url.origin !== publicOrigin || url.hash || !validMarkupPath(path, source.section)) continue
    if (isSitemapDirectorySection(source.section)) {
      const paths = nativeDirectories.get(source.section) ?? new Set<string>()
      paths.add(path)
      nativeDirectories.set(source.section, paths)
      continue
    }
    const paths = bySection.get(source.section) ?? new Set<string>()
    paths.add(path)
    bySection.set(source.section, paths)
  }
  return { publicOrigin, bySection, nativeDirectories }
}

/** ID-based public sources for rendered link reports, including rows outside the sitemap export. */
export async function originalLinkSourceWindow(section: ScheduledMarkupSection, after: number, limit: number) {
  let rows: { id: number; path: string | null }[]
  if (cursorCatalogSection(section)) {
    const entries = await publicCatalogPage(section, after, limit + 1, false)
    rows = (entries ?? []).map(row => ({ id: row.id, path: row.access === 'PUBLIC' ? row.url : null }))
  } else if (section === 'artist' || section === 'person') {
    const [enabled, closed] = await Promise.all([publicItemTypes(), closedSectionPlugins()])
    const now = new Date()
    const profiles = enabled.includes(section) ? publicProfileSitemapRows(section, after, limit + 1, now) : []
    const celebrities = section === 'person' && !closed.has('celebrities') && (enabled.includes('artist') || enabled.includes('person'))
      ? publicProfileSitemapRows('celebrity', after, limit + 1, now) : []
    rows = (await Promise.all([profiles, celebrities])).flat().sort((left, right) => left.id - right.id)
  } else if (publicDetailSection(section)) {
    const source = publicDetailSources[section]
    if (source.item && !(await publicItemTypes()).includes(source.item)) return { entries: [], next: null }
    rows = await source.read(after, limit + 1)
  } else if (section === 'form' || section === 'business' || section === 'collection' || section === 'franchise') {
    if (section === 'business' && (await closedSectionPlugins()).has('businesses')
      || section === 'franchise' && !(await publicItemTypes()).includes('game')) return { entries: [], next: null }
    const read = {
      ...cursorDirectorySections,
      collection: nextCollectionPath,
      franchise: nextFranchisePath,
    }[section]
    rows = []
    let cursor = after
    for (let index = 0; index <= limit; index++) {
      const row = await read(cursor)
      if (!row) break
      rows.push(row)
      cursor = row.id
    }
  } else return null
  const aliases = await loadRouteAliases()
  // People and celebrities have separate ID sequences. Include both public paths at a shared boundary ID.
  const boundary = rows[limit - 1]?.id
  const window = rows.filter((row, index) => index < limit || row.id === boundary)
  const entries = window.flatMap(row => {
    const path = row.path ? toPublicPath(row.path, aliases) : ''
    return validEditionAuditPath(path) ? [{ path, title: '' }] : []
  })
  return { entries, next: rows.length > window.length ? window.at(-1)?.id ?? null : null }
}

async function nextCollectionPath(after: number) {
  const row = await nextPublicCollectionForMarkup(after)
  return row && { id: row.id, path: `/collections/${row.id}` }
}

async function nextFranchisePath(after: number) {
  const row = await nextPublicFranchiseForMarkup(after)
  return row && { id: row.id, path: `/games/franchise/${encodeURIComponent(row.slug)}` }
}

async function runOriginalAudit(codes: TranslationLocale[], section: EditionAuditSection | undefined, after: number): Promise<EditionAudit> {
  const { publicOrigin, bySection } = await originalMarkupPaths(section)
  const sections = section ? [section] : editionAuditSections.filter(kind => bySection.has(kind))
  const summaries: EditionAudit['summaries'] = []
  const markupSamples: EditionMarkupSample[] = []
  for (const kind of sections) {
    const paths = [...(bySection.get(kind) ?? [])].sort()
    const through = after + sampleSize
    const batch = paths.slice(after, through)
    summaries.push({ section: kind, indexable: batch.length, issues: 0, next: paths.length > through ? through : null })
    for (const path of section ? batch : batch.slice(0, 1)) markupSamples.push({ section: kind, path, title: '', alternatePaths: null })
  }
  return { locales: codes, locale: 'fa', publicOrigin, summaries, markupSamples, findings: [], page: 1, pages: 1, total: 0 }
}

type SectionProgress<T> = Partial<Record<EditionAuditSection, T>>
export type ScheduledEditionProgress = {
  redirectRounds?: Partial<Record<TranslationLocale, Partial<Record<'page' | 'post', number>>>>
  originals: Partial<Record<ScheduledMarkupSection, string>>
  originalIds?: Partial<Record<ScheduledMarkupSection, number>>
  originalCelebrityId?: number
  translations: Partial<Record<TranslationLocale, SectionProgress<number>>>
}

function nextEditionId(locale: TranslationLocale, section: EditionAuditSection, after: number) {
  if (section === 'page' || section === 'post') return nextDocumentSitemapId(locale, section === 'page' ? 'pages' : 'posts', after)
  if (section === 'form') return nextFormSitemapId(locale, after)
  return nextCatalogSitemapId(locale, section, after)
}

async function nextMagazineListingPath(paths: string[], previous: string | undefined) {
  if (!previous) return paths[0]
  const url = new URL(previous, 'https://routes.invalid')
  const category = url.searchParams.get('category')
  const root = category ? url.pathname + '?category=' + encodeURIComponent(category) : url.pathname + '?page=1'
  if (paths.includes(root)) {
    const page = Number(url.searchParams.get('page') ?? '1')
    const { pages } = await publicJournalPagination(category ?? '', String(page))
    if (page < pages) return category ? root + '&page=' + (page + 1) : url.pathname + '?page=' + (page + 1)
  }
  return paths.find(path => path > root) ?? paths[0]
}

export async function scheduledEditionSamples(previousLocale: TranslationLocale | null, progress: ScheduledEditionProgress) {
  const [{ publicOrigin, bySection, nativeDirectories }, { codes }] = await Promise.all([originalMarkupPaths(), siteEditions()])
  const previousIndex = previousLocale ? codes.indexOf(previousLocale) : -1
  const locale = codes.length ? codes[(previousIndex + 1) % codes.length] : null
  const samples: EditionMarkupSample[] = []
  const originals = { ...progress.originals }
  const originalIds = { ...progress.originalIds }
  let originalCelebrityId = progress.originalCelebrityId
  const translations = { ...progress.translations }
  const redirectRounds = { ...progress.redirectRounds }
  const redirects: { path: string; canonical: string; section: 'page' | 'post' }[] = []
  for (const [section, entries] of bySection) {
    if (cursorCatalogSection(section) || cursorDirectorySection(section) || section === 'artist' || section === 'person') continue
    const paths = [...entries].sort()
    const last = originals[section]
    const path = (last && paths.find(value => value > last)) || paths[0]
    originals[section] = path
    samples.push({ section, path, title: '', alternatePaths: null })
  }
  // The taxonomy tree is bounded by its owner and forum visibility is already
  // fully evaluated in the sitemap. Rotate all of those paths, including deep children.
  for (const [section, entries] of nativeDirectories) {
    if (publicDetailSection(section)) continue
    if (section === 'site-index' || section === 'magazine-index' || section === 'membership-index') {
      const path = entries.values().next().value
      if (!path) continue
      const published: Record<string, string> = section === 'membership-index' ? { en: '/en' + path } : await publishedIndexes(section === 'magazine-index')
      const alternatePaths = publicationAlternates(path, published) ?? {}
      samples.push({ section, path, title: '', alternatePaths })
      if (locale && published[locale]) samples.push({ section, path: published[locale], title: '', alternatePaths })
      continue
    }
    const paths = [...entries].sort()
    const last = originals[section]
    const path = section === 'magazine-category'
      ? await nextMagazineListingPath(paths, last)
      : (last && paths.find(value => value > last)) || paths[0]
    originals[section] = path
    samples.push({ section, path, title: '', alternatePaths: null })
  }
  for (const section of cursorCatalogSections) {
    const after = originalIds[section] ?? 0
    const window = await publicCatalogPage(section, after, 1, false)
    if (window === null) continue
    const row = window[0] ?? (after > 0 ? (await publicCatalogPage(section, 0, 1, false))?.[0] : undefined)
    if (!row) { delete originalIds[section]; continue }
    originalIds[section] = row.id
    delete originals[section]
    const path = toPublicPath(row.url)
    if (validEditionAuditPath(path)) samples.push({ section, path, title: '', alternatePaths: null })
  }
  const closed = await closedSectionPlugins()
  for (const section of ['form', 'business'] as const) {
    if (section === 'business' && closed.has('businesses')) continue
    const after = originalIds[section] ?? 0
    const read = cursorDirectorySections[section]
    const row = await read(after) ?? (after > 0 ? await read(0) : null)
    if (!row) { delete originalIds[section]; continue }
    originalIds[section] = row.id
    delete originals[section]
    const path = toPublicPath(row.path)
    if (validEditionAuditPath(path)) samples.push({ section, path, title: '', alternatePaths: null })
  }
  const enabled = await publicItemTypes()
  for (const section of publicDetailSections) {
    const source = publicDetailSources[section]
    if (source.item && !enabled.includes(source.item)) continue
    const after = originalIds[section] ?? 0
    const [next] = await source.read(after, 1)
    const row = next ?? (after > 0 ? (await source.read(0, 1))[0] : undefined)
    if (row) {
      originalIds[section] = row.id
      if (!row.path) continue
      const path = toPublicPath(row.path)
      if (validEditionAuditPath(path)) samples.push({ section, path, title: '', alternatePaths: null })
    } else delete originalIds[section]
  }
  for (const section of ['artist', 'person'] as const) {
    if (!enabled.includes(section)) continue
    const after = originalIds[section] ?? 0
    const row = await nextPublicProfileSitemapRow(section, after) ?? (after > 0 ? await nextPublicProfileSitemapRow(section, 0) : null)
    if (!row) { delete originalIds[section]; continue }
    originalIds[section] = row.id
    delete originals[section]
    const path = toPublicPath(row.path)
    if (validEditionAuditPath(path)) samples.push({ section, path, title: '', alternatePaths: null })
  }
  if (!closed.has('celebrities') && (enabled.includes('artist') || enabled.includes('person'))) {
    const after = originalCelebrityId ?? 0
    const row = await nextPublicProfileSitemapRow('celebrity', after) ?? (after > 0 ? await nextPublicProfileSitemapRow('celebrity', 0) : null)
    originalCelebrityId = row?.id
    if (row) {
      const path = toPublicPath(row.path)
      if (validEditionAuditPath(path)) samples.push({ section: 'person', path, title: '', alternatePaths: null })
    }
  }
  const collectionAfter = originalIds.collection ?? 0
  const collection = await nextCollectionPath(collectionAfter)
    ?? (collectionAfter > 0 ? await nextCollectionPath(0) : null)
  if (collection) {
    originalIds.collection = collection.id
    const path = toPublicPath(collection.path)
    if (validEditionAuditPath(path)) samples.push({ section: 'collection', path, title: '', alternatePaths: null })
  } else delete originalIds.collection
  if (enabled.includes('game')) {
    const after = originalIds.franchise ?? 0
    const franchise = await nextFranchisePath(after) ?? (after > 0 ? await nextFranchisePath(0) : null)
    if (franchise) {
      originalIds.franchise = franchise.id
      const path = toPublicPath(franchise.path)
      if (validEditionAuditPath(path)) samples.push({ section: 'franchise', path, title: '', alternatePaths: null })
    } else delete originalIds.franchise
  }
  if (locale) {
    const visited = { ...translations[locale] }
    const originalSampleIndexes = new Map(samples.map((sample, index) => [sample.path, index]))
    const variants = await Promise.all(editionAuditSections.map(async section => {
      const after = visited[section] ?? 0
      const next = await nextEditionId(locale, section, after) ?? (after > 0 ? await nextEditionId(locale, section, 0) : null)
      if (next === null) return { section, next, sample: null }
      const { entries } = await sampleEditionSection(locale, section, next - 1, 1)
      return { section, next, sample: entries[0] ? editionSample(section, entries[0]) : null }
    }))
    for (const { section, next, sample } of variants) {
      // Advance the alias index only after a full pass over the documents in this family.
      if (next !== null && (section === 'page' || section === 'post') && next <= (visited[section] ?? 0)) {
        const round = (redirectRounds[locale]?.[section] ?? 0) + 1
        redirectRounds[locale] = { ...redirectRounds[locale], [section]: round }
      }
      if (next === null) delete visited[section]
      else visited[section] = next
      if (sample?.alternatePaths) {
        if (next !== null && (section === 'page' || section === 'post')) {
          const paths = await publishedRedirectPaths(locale, section === 'page' ? 'pages' : 'posts', next, sample.path)
          const round = redirectRounds[locale]?.[section] ?? 0
          if (paths.length) redirects.push({ path: paths[round % paths.length], canonical: sample.path, section })
        }
        const path = sample.alternatePaths.fa
        // The native plan anchor belongs to the cloud landing, checked separately by the worker.
        if (section === 'hosting-plan') {
          samples.push(sample)
          continue
        }
        const original = { ...sample, path }
        const index = originalSampleIndexes.get(path)
        if (index === undefined) {
          originalSampleIndexes.set(path, samples.length)
          samples.push(original)
        } else samples[index] = original
        samples.push(sample)
      }
    }
    translations[locale] = visited
  }
  return { publicOrigin, samples, redirects, locale, progress: { originals, originalIds, originalCelebrityId, translations, redirectRounds } }
}

export async function runEditionAudit(filters: URLSearchParams): Promise<EditionAudit | null> {
  const { codes } = await siteEditions()
  const requestedLocale = filters.get('lang')
  const requestedSection = filters.get('section')
  const cursor = filters.get('after') || '0'
  const locale = requestedLocale ? codes.find(code => code === requestedLocale) : codes[0]
  const section = editionAuditSections.find(key => key === requestedSection)
  if ((requestedLocale && requestedLocale !== 'fa' && !locale) || (requestedSection && !section)) return null
  const after = Number(cursor)
  if (!/^\d{1,10}$/.test(cursor) || after > 2_147_483_647 || (after > 0 && !section)) return null
  if (requestedLocale === 'fa' || !locale) return runOriginalAudit(codes, section, after)
  const sections = section ? [section] : editionAuditSections
  await loadRouteAliases()
  const [reports, publicBase] = await Promise.all([
    Promise.all(sections.map(key => checkSection(locale, key, after, codes, Boolean(section)))),
    siteBase(),
  ])
  const issues = reports.flatMap(report => report.findings)
  const pages = Math.max(1, Math.ceil(issues.length / pageSize))
  const page = Math.min(pages, Math.max(1, Math.floor(Number(filters.get('page')) || 1)))
  return {
    locales: codes, locale: locale ?? null, publicOrigin: new URL(publicBase).origin, summaries: reports.map(report => report.summary),
    markupSamples: reports.flatMap(report => report.markupSamples),
    findings: issues.slice((page - 1) * pageSize, page * pageSize), page, pages, total: issues.length,
  }
}
