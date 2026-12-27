import { GRID_HEADER, gridHeader } from '@/modules/site/domain/builder-grid'
import { NextRequest, NextResponse } from 'next/server'
import { resolvePublicRoute, loadSectionHosts, loadRouteAliases, routableSections, sectionHostsOrigin } from '@/modules/site/server/routes'
import { sectionHostRoute } from '@/modules/site/domain/section-hosts'
import { isModuleEnabled } from '@/extensions/server/modules'
import { pageCacheHandle, purgeSoon } from '@/modules/performance/server/pagecache'
import { installGate } from '@/modules/installer/server/gate'
import { mutationOrigin } from '@/platform/http/origin-policy'
import { nativeControlPlaneTarget } from '@/modules/server-panel/domain/control-plane'
import { contentSecurityPolicy, newNonce, nonceOf, usesNonce } from '@/platform/http/csp'
import { requireUser } from '@/modules/identity/server/access'
import { loadMaintenance, maintenanceBases } from '@/modules/site/server/maintenance'
import { maintenanceResponse } from '@/modules/site/server/maintenance-response'
import { maintenanceDecision, openDuringSiteMaintenance, runsSection, sectionOfPath, type MaintenanceSectionId } from '@/modules/site/domain/maintenance'
import { localizedRequest, PUBLICATION_LOCALE_HEADER } from '@/modules/content/domain/publication-locales'
import { loadSectionAccess, sectionLock } from '@/modules/account/server/section-access'
import { opensDuringMaintenance } from '@/modules/account/server/maintenance-access'
import { sectionLoginPath, sectionOfApi } from '@/modules/account/domain/section-access'
import { translationRequestScope, TRANSLATION_SCOPE_HEADER } from '@/i18n/translation'
import { englishInterfacePath } from '@/i18n/site-navigation'
import { isRecoveryLogin, RECOVERY_LOGIN_HEADER } from '@/modules/identity/domain/recovery-login'
import { isStudioPreviewRequest, studioThemePreviewId, STUDIO_PREVIEW_HEADER, STUDIO_THEME_HEADER } from '@/modules/site/domain/studio-preview'

const REQUEST_ID = /^[A-Za-z0-9._:-]{8,128}$/
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
// Server-to-server callbacks authenticate with signatures/secrets (a bank also sends the
// payer's browser back with a cross-site POST); NextAuth ships its own CSRF token flow.
const ORIGIN_EXEMPT = /^\/api\/(auth\/|payment\/|telegram\/|internal\/|feeds\/|newsletter\/unsubscribe)/

/** The hosts this site answers on. */
function ownHosts(req: NextRequest): Array<string | null> {
  let configured: string | null = null
  try { configured = process.env.NEXTAUTH_URL ? new URL(process.env.NEXTAUTH_URL).host : null } catch { configured = null }
  // Next may normalize nextUrl to localhost even when the browser used 127.0.0.1.
  // Compare with the actual request Host, never an untrusted forwarded host.
  return [req.headers.get('host') || req.nextUrl.host, configured]
}

/** State-changing API calls authenticate their origin before reaching their handlers. */
function mutationOriginRefusal(req: NextRequest): NextResponse | null {
  if (!MUTATING_METHODS.has(req.method) || !req.nextUrl.pathname.startsWith('/api/') || ORIGIN_EXEMPT.test(req.nextUrl.pathname)) return null
  const verdict = mutationOrigin({
    origin: req.headers.get('origin'), secFetchSite: req.headers.get('sec-fetch-site'), referer: req.headers.get('referer'),
    hasCookies: Boolean(req.headers.get('cookie')?.trim()), hosts: ownHosts(req),
  })
  if (verdict === 'foreign-origin') return NextResponse.json({ error: 'forbidden origin' }, { status: 403 })
  // Signed in by cookie but silent about where the request was made: no current browser does that.
  if (verdict === 'origin-required') return NextResponse.json({ error: 'origin required' }, { status: 403 })
  return null
}

/** The headers every response carries. `nonce` is the one the scripts of this response's body carry. */
function applySecurityHeaders(req: NextRequest, response: Response, nonce: string | null) {
  const path = req.nextUrl.pathname
  const cloudPrivate = /^\/cloud\/dashboard(?:\/|$)/.test(path)
  const sharedCart = /^\/(?:shared-cart|api\/cart\/share)(?:\/|$)/.test(path)
  response.headers.set('x-content-type-options', 'nosniff')
  // Reset, payment and share links carry private identifiers in their URLs.
  response.headers.set('referrer-policy', cloudPrivate || sharedCart || path === '/reset-password' || path.startsWith('/pay/') ? 'no-referrer' : 'strict-origin-when-cross-origin')
  response.headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=(self)')
  // Private areas stay out of search results even when a link to them is found elsewhere.
  if (/^\/(admin|dashboard)(\/|$)/.test(path)) response.headers.set('x-robots-tag', 'noindex, nofollow')
  if (cloudPrivate || path.startsWith('/pay/')) {
    response.headers.set('x-robots-tag', 'noindex, nofollow')
    response.headers.set('cache-control', 'private, no-store')
  }
  // The Telegram mini app must stay embeddable in the Telegram webview.
  if (!path.startsWith('/miniapp')) response.headers.set('x-frame-options', 'SAMEORIGIN')
  response.headers.set('content-security-policy', contentSecurityPolicy({ path, nonce, production: process.env.NODE_ENV === 'production' }))

  if (process.env.NODE_ENV === 'production') {
    response.headers.set('strict-transport-security', 'max-age=15552000; includeSubDomains')
  }
}

const NOT_ALIASED = /^\/(api|admin|_next|dl|files|maintenance)(\/|$)/
// Writes by admins can change public pages; these never do.
const ADMIN_WRITE = /^\/api\/admin\//
const ADMIN_WRITE_SKIP = /^\/api\/admin\/(optimization|performance|monitoring|chat|crm|crm-notes|audit|analytics|backups|incidents|extensions\/state|packages\/[^/]+\/(?:manifest-preview|draft)$)(\/|$)/

export async function proxy(req: NextRequest) {
  const incoming = req.headers.get('x-request-id')?.trim() || ''
  const requestId = REQUEST_ID.test(incoming) ? incoming : crypto.randomUUID()
  const headers = new Headers(req.headers)
  headers.delete(PUBLICATION_LOCALE_HEADER)
  headers.delete(RECOVERY_LOGIN_HEADER)
  headers.delete(STUDIO_PREVIEW_HEADER)
  headers.delete(STUDIO_THEME_HEADER)
  headers.delete(GRID_HEADER)
  const gridView = Array.from(req.nextUrl.searchParams.keys()).some(key => key.startsWith('mbg_'))
  const grids = gridView && req.method === 'GET' ? gridHeader(req.nextUrl.searchParams) : ''
  if (grids) headers.set(GRID_HEADER, grids)
  const studioPreview = isStudioPreviewRequest(req.method, req.nextUrl.searchParams, req.headers, req.headers.get('host') || req.nextUrl.host)
  if (studioPreview) headers.set(STUDIO_PREVIEW_HEADER, '1')
  const recoveryLogin = isRecoveryLogin(req.method, req.nextUrl.pathname, req.nextUrl.searchParams)
  headers.set('x-request-id', requestId)
  headers.delete(TRANSLATION_SCOPE_HEADER)
  // One nonce per response. Next reads it from the policy on the request and puts it on the scripts it writes;
  // the layout reads x-nonce for its own. A value sent by the visitor is never used.
  const nonce = usesNonce(req.nextUrl.pathname) ? newNonce() : null
  async function closedPage(scope: 'site' | MaintenanceSectionId, retryAfter: number) {
    const { notice, renderedNonce } = await maintenanceResponse(req, scope, retryAfter)
    notice.headers.set('x-request-id', requestId)
    applySecurityHeaders(req, notice, renderedNonce ?? nonce)
    // The returned document belongs to the maintenance route, even on an alias.
    notice.headers.set('content-security-policy', contentSecurityPolicy({ path: '/maintenance', nonce: renderedNonce ?? nonce, production: process.env.NODE_ENV === 'production' }))
    return notice
  }
  headers.delete('x-nonce')
  if (nonce) {
    headers.set('x-nonce', nonce)
    headers.set('content-security-policy', contentSecurityPolicy({ path: req.nextUrl.pathname, nonce, production: process.env.NODE_ENV === 'production' }))
  } else headers.delete('content-security-policy')

  if (studioPreview && req.nextUrl.pathname === '/' && req.nextUrl.searchParams.has('theme')) {
    const themeId = studioThemePreviewId(req.nextUrl.searchParams)
    const { requirePerm } = await import('@/modules/identity/server/access')
    if (!themeId || !await requirePerm(req, 'settings.manage').catch(() => null)) {
      const denied = new NextResponse(null, { status: themeId ? 403 : 400, headers: {
        'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', 'x-request-id': requestId,
      } })
      applySecurityHeaders(req, denied, nonce)
      return denied
    }
    headers.set(STUDIO_THEME_HEADER, themeId)
  }

  // Before the first install every page leads to the web installer (never on a working site).
  const setup = await installGate(req, headers).catch(() => null)
  if (setup) {
    if (setup.headers.has('x-middleware-next')) {
      const refusal = mutationOriginRefusal(req)
      if (refusal) return refusal
    }
    setup.headers.set('x-request-id', requestId)
    applySecurityHeaders(req, setup, nonce)
    return setup
  }

  // Explicit first-party aliases are entry points to the same section, never a
  // second auth origin. Private navigation returns to the canonical host.
  let hostRoute: ReturnType<typeof sectionHostRoute> = null
  const origin = sectionHostsOrigin(), actualHost = req.headers.get('host') || req.nextUrl.host
  if (origin && actualHost.toLowerCase() !== new URL(origin).host.toLowerCase()) {
    try {
      const [{ hosts }, aliases] = await Promise.all([loadSectionHosts(), loadRouteAliases()])
      hostRoute = sectionHostRoute({ host: actualHost, path: req.nextUrl.pathname, hosts, aliases, sections: routableSections(), origin })
    } catch {
      return NextResponse.json({ error: 'تنظیم دامنهٔ بخش در دسترس نیست' }, { status: 503, headers: { 'cache-control': 'no-store' } })
    }
    if (hostRoute && !await isModuleEnabled(hostRoute.module)) return NextResponse.json({ error: 'این بخش غیرفعال است' }, { status: 404, headers: { 'cache-control': 'no-store' } })
    if (hostRoute?.kind === 'redirect') {
      if (MUTATING_METHODS.has(req.method)) {
        const refused = NextResponse.json({ error: 'این درخواست را از دامنهٔ اصلی انجام دهید' }, { status: 403 })
        refused.headers.set('cache-control', 'private, no-store'); refused.headers.set('x-request-id', requestId)
        applySecurityHeaders(req, refused, nonce)
        return refused
      }
      const target = new URL(hostRoute.origin || new URL(origin).protocol + '//' + actualHost)
      target.pathname = hostRoute.path
      target.search = req.nextUrl.search
      const redirect = NextResponse.redirect(target, 307)
      redirect.headers.set('cache-control', 'private, no-store'); redirect.headers.set('x-request-id', requestId)
      applySecurityHeaders(req, redirect, nonce)
      return redirect
    }
  }

  const refusal = mutationOriginRefusal(req)
  if (refusal) return refusal

  // The whole site closed. Decided before everything below, so nothing behind it answers; the switch in the server's
  // environment is the way back in if the admin cannot be reached.
  headers.delete('x-site-maintenance')
  const closure = process.env.SITE_MAINTENANCE_BYPASS === '1' ? null : (await loadMaintenance().catch(() => null))?.site
  if (closure?.enabled && !openDuringSiteMaintenance(req.nextUrl.pathname)) {
    const account = await requireUser(req).catch(() => null)
    if (await opensDuringMaintenance(account, closure)) headers.set('x-site-maintenance', '1')
    else {
      const seconds = closure.reopensAt ? Math.max(60, Math.ceil((new Date(closure.reopensAt).getTime() - Date.now()) / 1000)) : 3600
      if (req.nextUrl.pathname.startsWith('/api/')) return NextResponse.json({ error: 'سایت در حال تعمیر است' }, { status: 503, headers: { 'retry-after': String(seconds), 'cache-control': 'no-store' } })
      return closedPage('site', seconds)
    }
  }

  // Recovery sign-in has no configurable public routing, package or cache dependency.
  if (recoveryLogin && !hostRoute) {
    headers.set(RECOVERY_LOGIN_HEADER, '1')
    const response = NextResponse.next({ request: { headers } })
    response.headers.set('x-request-id', requestId)
    response.headers.set('cache-control', 'private, no-store')
    applySecurityHeaders(req, response, nonce)
    response.headers.set('referrer-policy', 'no-referrer')
    return response
  }

  // A section in maintenance or limited to groups closes its API with its pages.
  const apiSection = sectionOfApi(req.nextUrl.pathname)
  if (apiSection) {
    if ((await loadMaintenance().catch(() => null))?.[apiSection]?.enabled) {
      const account = await requireUser(req).catch(() => null)
      if (!runsSection(account ? { role: account.role, roleId: account.roleId ?? null, permissions: account.permissions } : null, apiSection)) return NextResponse.json({ error: 'این بخش در حال به‌روزرسانی است' }, { status: 503, headers: { 'retry-after': '3600', 'cache-control': 'no-store' } })
    }
    const lock = await sectionLock(apiSection, () => requireUser(req).catch(() => null))
    if (lock !== 'open') return NextResponse.json({ error: lock === 'login' ? 'برای این بخش وارد حساب خود شوید' : 'این بخش برای گروه‌های خاصی باز است' }, { status: lock === 'login' ? 401 : 403, headers: { 'cache-control': 'no-store' } })
  }

  // An admin change may alter public pages: the guest page cache is emptied shortly after it.
  if (MUTATING_METHODS.has(req.method) && ADMIN_WRITE.test(req.nextUrl.pathname) && !ADMIN_WRITE_SKIP.test(req.nextUrl.pathname)) purgeSoon('admin-change')

  // Section addresses chosen by the site owner (/game for /games, /discourse for /forum …).
  let response: Response | null = null
  let canonicalPath = req.nextUrl.pathname
  let englishView = false
  let redirected = false
  if ((req.method === 'GET' || req.method === 'HEAD') && !NOT_ALIASED.test(req.nextUrl.pathname)) {
    const publication = localizedRequest(req.nextUrl.pathname)
    let decision = publication
      ? 'rewrite' in publication && publication.rewrite ? { kind: 'rewrite' as const, path: publication.rewrite } : null
      : hostRoute?.kind === 'rewrite' ? { kind: 'rewrite' as const, path: hostRoute.path } : await resolvePublicRoute(req.nextUrl.pathname)
    if (!publication && !hostRoute && req.nextUrl.pathname.startsWith('/en/')) {
      const publicPath = req.nextUrl.pathname.slice(3)
      const resolved = await resolvePublicRoute(publicPath)
      const internal = resolved?.kind === 'rewrite' ? resolved.path : publicPath
      if (resolved?.kind !== 'redirect' && englishInterfacePath(internal)) {
        decision = { kind: 'rewrite', path: internal }
        englishView = true
        headers.set(PUBLICATION_LOCALE_HEADER, 'en')
      }
    }
    if (publication) {
      canonicalPath = publication.guardPath
      headers.set(PUBLICATION_LOCALE_HEADER, publication.locale)
    } else if (decision?.kind === 'rewrite') canonicalPath = decision.path
    else if (decision) redirected = true

    // A section in maintenance shows its notice to everybody but the people who run it. Asked under the section's own
    // address, whatever address it is published under. Who is asking is read from the account as it is now (its role today,
    // not the one it signed in with), and only for a request that would otherwise get the notice.
    headers.delete('x-maintenance-preview')
    if (!redirected) {
      const state = await loadMaintenance().catch(() => null)
      if (state && Object.values(state).some((section) => section.enabled)) {
        const bases = maintenanceBases()
        const closed = maintenanceDecision({ path: canonicalPath, state, bases, viewer: null })
        const account = closed.action === 'notice' ? await requireUser(req).catch(() => null) : null
        const verdict = account ? maintenanceDecision({ path: canonicalPath, state, bases, viewer: { role: account.role, roleId: account.roleId ?? null, permissions: account.permissions } }) : closed
        if (verdict.action === 'notice') return closedPage(verdict.section, 3600)
        // The people who run the section see it as it is, and are told nobody else does.
        if (verdict.action === 'pass' && verdict.preview) headers.set('x-maintenance-preview', verdict.preview)
      }
      // A section limited to groups, decided before the page cache: guests are asked to sign in, other members told so.
      const limits = await loadSectionAccess()
      const section = Object.keys(limits).length ? sectionOfPath(canonicalPath, maintenanceBases()) : null
      const lock = section ? await sectionLock(section, () => requireUser(req).catch(() => null)) : 'open'
      if (lock === 'login') {
        const url = req.nextUrl.clone()
        const target = new URL(sectionLoginPath(req.nextUrl.pathname, req.nextUrl.search), url)
        const signIn = NextResponse.redirect(target, 307)
        signIn.headers.set('cache-control', 'no-store')
        signIn.headers.set('x-request-id', requestId)
        applySecurityHeaders(req, signIn, nonce)
        return signIn
      }
      if (lock === 'refused') {
        const url = req.nextUrl.clone()
        url.pathname = '/section-locked'
        url.search = `?section=${section}`
        const notice = NextResponse.rewrite(url, { request: { headers }, status: 403 })
        notice.headers.set('x-robots-tag', 'noindex')
        notice.headers.set('cache-control', 'no-store')
        notice.headers.set('x-request-id', requestId)
        applySecurityHeaders(req, notice, nonce)
        return notice
      }
    }
    if (!publication && /^\/(?:p\/[^/]+|blog(?:\/[^/]+)?)$/.test(canonicalPath)) headers.set(PUBLICATION_LOCALE_HEADER, 'fa')
    // Only shared English views can contain untranslated public source text.
    // A published article or page is always served without the browser translator.
    const sharedView = !publication || req.nextUrl.pathname === '/en' || req.nextUrl.pathname === '/en/blog'
    if (sharedView && !redirected && !headers.has('x-maintenance-preview') && !headers.has('x-site-maintenance')) {
      const privateRequest = req.headers.has('authorization') || req.nextUrl.searchParams.get('chat') === '1'
      const scope = translationRequestScope(canonicalPath, req.headers.get('cookie') || '', privateRequest)
      headers.set(TRANSLATION_SCOPE_HEADER, scope)
    }
    if (decision) {
      const url = req.nextUrl.clone()
      url.pathname = decision.path
      response = decision.kind === 'redirect' ? NextResponse.redirect(url, 308) : NextResponse.rewrite(url, { request: { headers } })
    }
  }
  // Guests get public pages from the page cache (see Optimization in the admin); everything else goes on.
  if (!gridView && !englishView && !localizedRequest(req.nextUrl.pathname) && !studioPreview && !hostRoute && !redirected && req.method === 'GET' && !NOT_ALIASED.test(req.nextUrl.pathname)) {
    const cached = await pageCacheHandle({
      request: req, canonicalPath, publicPath: req.nextUrl.pathname,
      // The raw address: Next strips `?_rsc=` (client-side navigation) from nextUrl, and those requests must never be cached.
      search: new URL(req.url).search, host: req.headers.get('host') || req.nextUrl.host,
      port: req.nextUrl.port, proto: req.headers.get('x-forwarded-proto') || req.nextUrl.protocol.replace(':', ''),
      nonce,
    }).catch(() => null)
    if (cached) {
      cached.headers.set('x-request-id', requestId)
      // A stored page was given this response's nonce. An answer passed on as it was rendered keeps the nonce it was rendered with.
      applySecurityHeaders(req, cached as NextResponse, nonceOf(cached.headers.get('content-security-policy')) ?? nonce)
      return cached
    }
  }
  // Mail sent before this change already uses this HTTPS address. GET stays a confirmation page.
  if (!response && req.method === 'POST' && req.nextUrl.pathname === '/newsletter/unsubscribe') {
    const { POST_unsubscribe } = await import('@/modules/mail/server/http/newsletter-unsubscribe')
    response = await POST_unsubscribe(req)
  }
  const controlPlane = nativeControlPlaneTarget(req.nextUrl.pathname, req.nextUrl.search, !!process.env.ENGINEERING_RUN_ID)
  if (!response && controlPlane) response = NextResponse.rewrite(controlPlane, { request: { headers } })
  response ||= NextResponse.next({ request: { headers } })
  response.headers.set('x-request-id', requestId)
  applySecurityHeaders(req, response, nonce)
  if (studioPreview || gridView) {
    response.headers.set('cache-control', 'private, no-store')
    response.headers.set('x-robots-tag', 'noindex, nofollow')
  }
  if (hostRoute) {
    response.headers.set('cache-control', 'private, no-store')
    // Main-domain URLs remain the indexable canonical publication.
    response.headers.set('x-robots-tag', 'noindex, follow')
    if (hostRoute.module === 'mobocom-pay') response.headers.set('referrer-policy', 'no-referrer')
  }
  // An English interface alone does not establish an independent content translation.
  if (englishView) response.headers.set('x-robots-tag', 'noindex, follow')
  return response
}

export const config = {
  // Large signed packages stream directly; their route applies the same canonical
  // install/origin policy, fresh server unlock, permissions and private headers.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|api/admin/server/updates/package$).*)'],
}
