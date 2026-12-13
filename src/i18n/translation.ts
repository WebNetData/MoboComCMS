// The page translated by the Google Translate widget (plugin `google-translate`), read from its own `googtrans`
// cookie (`/fa/<target>`). Pure: the root layout reads it on the server, the plugin in the browser.

import { directionOfLanguage } from './language-direction'
import { isTranslationLocale } from './publication-languages'

const TARGET = /^[a-z]{2,3}(?:-[A-Za-z]{4})?(?:-[A-Za-z]{2}|-\d{3})?$/

/** The language the page is translated into, or '' while it reads in its own language. */
export function translationTarget(cookie: string | undefined | null): string {
  let value = String(cookie || '')
  try { value = decodeURIComponent(value) } catch { return '' }
  const target = /^\/[^/]+\/([^/]+)$/.exec(value)?.[1] || ''
  return TARGET.test(target) && target !== 'fa' ? target : ''
}

export const isRtlLanguage = (code: string) => directionOfLanguage(code) === 'rtl'

/** The page's direction while translated: a left-to-right language turns the whole site left to right. */
export function translatedDirection(cookie: string | undefined | null): 'ltr' | 'rtl' | null {
  const target = translationTarget(cookie)
  return target ? directionOfLanguage(target) : null
}

export const TRANSLATION_SCOPE_HEADER = 'x-mobocom-translation-scope'

const PUBLIC_TRANSLATION_PAGES = new Set([
  '/', '/blog', '/music', '/music/albums', '/music/browse', '/music/playlists',
  '/cinema', '/cinema/browse', '/cinema/calendar', '/people',
  '/games', '/games/browse', '/games/calendar', '/games/franchises', '/games/top',
  '/software', '/software/browse', '/software/releases', '/products',
  '/forum', '/forum/categories', '/forum/leaderboard', '/forum/search', '/search',
])
const PUBLIC_TRANSLATION_DETAIL = [
  /^\/(?:p|blog|cinema|games|software|products)\/[^/]+$/,
  /^\/music\/(?:album|artist|playlist|track)\/[^/]+$/,
  /^\/forum\/(?:c|t|tag)\/[^/]+$/,
  /^\/(?:cinema|games|music|software)\/category\/[^/]+(?:\/[^/]+)*$/,
]
const NON_PUBLIC_TRANSLATION_PAGE = /^\/(?:cinema|music)\/history$/
const PRIVATE_TRANSLATION_COOKIE = /(?:^|;\s*)(?:(?:__Secure-)?next-auth\.session-token(?:\.\d+)?|mc_preview)=/

export function isPublicTranslationPath(path: string) {
  const clean = path.replace(/\/$/, '') || '/'
  return !NON_PUBLIC_TRANSLATION_PAGE.test(clean) &&
    (PUBLIC_TRANSLATION_PAGES.has(clean) || PUBLIC_TRANSLATION_DETAIL.some(pattern => pattern.test(clean)))
}

export function translationRequestScope(path: string, cookies: string, privateRequest = false) {
  if (privateRequest || PRIVATE_TRANSLATION_COOKIE.test(cookies)) return 'private'
  return isPublicTranslationPath(path) ? 'public' : 'guest'
}

export function offeredTranslationLanguages(configured: unknown) {
  return [...new Set(String(configured || 'en').split(/[,،]/).flatMap(input => {
    const code = input.trim().toLowerCase()
    if (!TARGET.test(code) || code === 'fa') return []
    try { return Intl.getCanonicalLocales(code) } catch { return [] }
  }))]
}

// Keep Google's translated DOM out of React route transitions. A fresh
// document also lets the server re-evaluate the translation boundary.
export function translationDocumentNavigation(target: string, currentHref: string, href: string) {
  const current = new URL(currentHref)
  let destination: URL
  try { destination = new URL(href, current) } catch { return false }
  if (destination.origin !== current.origin || destination.protocol !== current.protocol) return false
  const activeLocale = current.pathname.split('/')[1]
  const nextLocale = destination.pathname.split('/')[1]
  if (!target && !(activeLocale !== nextLocale && (isTranslationLocale(activeLocale) || isTranslationLocale(nextLocale)))) return false
  return !destination.hash || destination.pathname !== current.pathname || destination.search !== current.search
}
