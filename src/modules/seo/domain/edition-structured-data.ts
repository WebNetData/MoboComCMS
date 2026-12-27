import type { ScheduledMarkupSection } from './edition-audit'

export type StructuredDataFinding = 'schema-invalid' | 'schema-missing' | 'schema-reference'

const sourceTypes: Partial<Record<ScheduledMarkupSection, readonly string[]>> = {
  page: ['BreadcrumbList'],
  post: ['BlogPosting', 'Article', 'NewsArticle'],
  product: ['Product', 'BreadcrumbList'],
  game: ['VideoGame'],
  title: ['Movie', 'TVSeries'],
  software: ['SoftwareApplication'],
  'software-release': ['SoftwareApplication'],
  'music-playlist': ['CollectionPage'],
  'studio-reviews': ['CollectionPage'],
  'forum-tag': ['CollectionPage'],
  'community-tag': ['CollectionPage'],
  'forum-profile': ['ProfilePage'],
  'community-profile': ['ProfilePage'],
  'package-page': ['WebPage'],
  'seller-shop': ['CollectionPage'],
  'forum-related': ['CollectionPage'],
  track: ['MusicRecording'],
  album: ['MusicAlbum'],
  studio: ['ProfilePage'],
  business: ['ProfilePage'],
  prompt: ['CreativeWork'],
  thread: ['DiscussionForumPosting'],
  person: ['Person'],
  artist: ['Person'],
  form: ['WebPage'],
  collection: ['CollectionPage'],
  taxonomy: ['CollectionPage'],
  'forum-category': ['CollectionPage'],
  franchise: ['CollectionPage'],
  directory: ['CollectionPage'],
  'media-home': ['CollectionPage'],
  'section-directory': ['CollectionPage'],
  'studio-section': ['WebPage'],
  'site-index': ['WebPage', 'CollectionPage'],
  'magazine-index': ['CollectionPage'],
  'magazine-category': ['CollectionPage'],
  'store-listing': ['CollectionPage'],
  'membership-index': ['WebPage'],
  'public-service': ['WebPage'],
  'repository-index': ['CollectionPage'],
  'repository-package': ['Product'],
  'cloud-entry': ['WebPage'],
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function mentionsType(node: Record<string, unknown>, expected: readonly string[]) {
  const type = node['@type']
  const types: unknown[] = Array.isArray(type) ? type : [type]
  return types.some(value => typeof value === 'string' && expected.includes(value))
}

export function inspectEditionStructuredData(
  scripts: string[], section: ScheduledMarkupSection, path: string, alternates: Record<string, string>, origin: string,
): StructuredDataFinding[] {
  const language = Object.keys(alternates).find(key => key !== 'fa' && key !== 'x-default' && alternates[key] === path)
  const sourcePath = alternates.fa
  const expected = language && section !== 'post' && section !== 'magazine-index' && section !== 'site-index' ? ['WebPage'] : sourceTypes[section]
  const canonical = new URL(path, origin).href
  const directoryPage = section === 'directory' || section === 'taxonomy' || section === 'forum-category'
    || section === 'seller-shop' || section === 'package-page'
    || section === 'franchise' || section === 'media-home' || section === 'section-directory' || section === 'studio-section' || section === 'music-playlist' || section === 'studio-reviews' || section === 'forum-tag' || section === 'forum-related'
    || section === 'community-tag' || section === 'site-index' || section === 'magazine-index' || section === 'membership-index' || section === 'public-service' || section === 'cloud-entry'
    || section === 'repository-index' || section === 'repository-package' || section === 'magazine-category' || section === 'store-listing'
  let invalid = false
  let foundType = false
  let foundReference = false
  for (const script of scripts) {
    let root: unknown
    try { root = JSON.parse(script) } catch { invalid = true; continue }
    if (!(isRecord(root) || Array.isArray(root))) { invalid = true; continue }
    const nodes: unknown[] = [root]
    while (nodes.length) {
      const node = nodes.pop()
      if (Array.isArray(node)) {
        for (const item of node) nodes.push(item)
      } else if (isRecord(node)) {
        if (Array.isArray(node['@graph'])) nodes.push(node['@graph'])
        if (!expected || !mentionsType(node, expected)) continue
        foundType = true
        if (section === 'post') {
          const entity = node.mainEntityOfPage
          foundReference ||= isRecord(entity) && entity['@id'] === new URL(path, origin).href &&
            (!language || node.inLanguage === language)
        } else if (section === 'site-index') {
          foundReference ||= node.url === canonical && node.inLanguage === (language ?? 'fa')
        } else if (section === 'magazine-index' || section === 'membership-index') {
          foundReference ||= node.url === canonical && (!language || node.inLanguage === language)
        } else if (language && sourcePath) {
          const source = node.translationOfWork
          foundReference ||= node.url === new URL(path, origin).href && node.inLanguage === language &&
            isRecord(source) && source.url === new URL(sourcePath, origin).href
        } else if (section === 'form' || section === 'thread' || section === 'software-release') {
          foundReference ||= node.url === canonical && node.inLanguage === 'fa'
        } else if (section === 'collection') {
          foundReference ||= node.url === canonical && isRecord(node.mainEntity) && mentionsType(node.mainEntity, ['ItemList'])
        } else if (section === 'forum-profile' || section === 'community-profile') {
          foundReference ||= node.url === canonical && isRecord(node.mainEntity) && mentionsType(node.mainEntity, ['Person']) && node.mainEntity.url === canonical
        } else if (directoryPage) {
          foundReference ||= node.url === canonical
        }
      }
    }
  }
  const findings: StructuredDataFinding[] = []
  if (invalid) findings.push('schema-invalid')
  if (expected && !foundType) findings.push('schema-missing')
  if (foundType && (section === 'post' || section === 'form' || section === 'thread' || section === 'collection' || section === 'software-release' || section === 'forum-profile'
    || section === 'community-profile' || directoryPage || (language && sourcePath)) && !foundReference) findings.push('schema-reference')
  return findings
}
