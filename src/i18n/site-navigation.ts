import { isTranslationLocale } from './publication-languages'
import { storeCheckoutLanguagePath } from '@/modules/checkout/domain/language'

export function resolveMenuLocale(interfaceLocale: string, edition: unknown, codes: readonly string[]) {
  return isTranslationLocale(edition) && codes.includes(edition) ? edition : interfaceLocale
}

// Only known public views with a native interface. Editorial permalinks
// have their own publication resolver. Never prefix private or action URLs.
const sections = new Set([
  '/products', '/music', '/music/albums', '/music/artists', '/music/browse', '/music/playlists',
  '/cinema', '/cinema/browse', '/cinema/calendar', '/cinema/people',
  '/games', '/games/browse', '/games/calendar', '/games/franchises', '/games/top',
  '/software', '/software/browse', '/software/releases', '/people', '/businesses',
  '/prompts', '/prompts/library', '/forum', '/forum/categories', '/forum/leaderboard', '/forum/search', '/search', '/vip',
])
const detail = /^\/(?:(?:games|products|cinema|software|businesses)|music\/(?:album|track|artist|playlist)|games\/franchise|cinema\/people|prompts\/templates|forum\/(?:c|t|tag))\/[^/]+$/
const category = /^\/(?:games|music|cinema|software)\/category\/[^/]+(?:\/[^/]+)*$/

export function englishInterfacePath(path: string) {
  if (sections.has(path)) return true
  if (!detail.test(path) && !category.test(path)) return false
  try {
    const decoded = decodeURIComponent(path)
    if (/[%\\?#\s\u0000-\u001f]/.test(decoded) || decoded.split('/').length !== path.split('/').length) return false
    if (decoded.split('/').some(part => part === '.' || part === '..')) return false
    return !/^\/(?:cinema\/history|businesses\/activity)$/i.test(decoded)
  } catch { return false }
}

export function editionLink(edition: string, links: Record<string, string>, internal: string, published: string) {
  if (!isTranslationLocale(edition) || !internal.startsWith('/') || internal.startsWith('//') ||
      !published.startsWith('/') || published.startsWith('//')) return published
  const path = published.split(/[?#]/, 1)[0]
  const suffix = published.slice(path.length)
  const route = internal.split(/[?#]/, 1)[0]
  if (route === '/') return '/' + edition + suffix
  if (Object.hasOwn(links, path)) return links[path] + suffix
  if (edition === 'en' && englishInterfacePath(route)) return '/en' + published
  return storeCheckoutLanguagePath(published, edition)
}
