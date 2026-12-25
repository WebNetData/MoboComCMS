import { isCanonicalListingPath, validEditionAuditPath } from '@/modules/seo/domain/edition-audit'
import { isCelebrityDirectoryTab } from '@/modules/celebrities/domain/celebrities'
import { isCommunityTagPath } from '@/modules/community/domain/community'
import { PRIVATE_PATHS } from '@/modules/seo/domain/seo'

function appOrigin() {
  const url = new URL(process.env.INTERNAL_APP_ORIGIN || `http://127.0.0.1:${process.env.PORT || '3000'}`)
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('Invalid SEO loopback origin')
  if (url.hostname === 'localhost') url.hostname = '127.0.0.1'
  return url
}

export function publicProbePath(path: string) {
  if (path === '/') return true
  // Only the marketing landing is publicly indexable. All Pay subpaths stay excluded.
  if (path === '/pay') return true
  const [pathname] = isCelebrityDirectoryTab(path) || isCommunityTagPath(path) || isCanonicalListingPath(path) ? path.split('?') : [path]
  if (pathname.length > 512 || !validEditionAuditPath(pathname.replace(/\/$/, ''))) return false
  const decoded = decodeURIComponent(pathname).toLowerCase()
  if (/[?#%]/.test(decoded)) return false
  return !PRIVATE_PATHS.some(prefix => {
    const root = prefix.replace(/\/$/, '')
    return decoded === root || decoded.startsWith(root + '/')
  })
}

export function readPublicSeoDocument(path: string, publicOrigin: URL, init: RequestInit) {
  if (!publicProbePath(path)) throw new Error('Invalid SEO document path')
  const origin = appOrigin()
  const timeout = AbortSignal.timeout(5_000)
  const target = new URL(origin)
  const [pathname, search] = path.split('?')
  target.pathname = pathname
  target.search = search ?? ''
  return fetch(target, {
    method: 'GET', cache: 'no-store', credentials: 'omit', redirect: 'manual',
    signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
    headers: { host: publicOrigin.host, 'x-forwarded-host': publicOrigin.host,
      'x-forwarded-proto': publicOrigin.protocol.slice(0, -1), accept: 'text/html', 'user-agent': 'Googlebot' },
  })
}
