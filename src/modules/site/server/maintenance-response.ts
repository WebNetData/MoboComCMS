import type { NextRequest } from 'next/server'
import { DEFAULT_MESSAGE, DEFAULT_TITLE, type MaintenanceSectionId } from '@/modules/site/domain/maintenance'
import { nonceOf } from '@/platform/http/csp'

const HTML = 'text/html; charset=utf-8'

function noticeUrl(scope: 'site' | MaintenanceSectionId) {
  const origin = new URL(process.env.INTERNAL_APP_ORIGIN || `http://127.0.0.1:${process.env.PORT || '3000'}`)
  if (origin.protocol !== 'http:' || origin.username || origin.password
      || !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname)) {
    throw new Error('Invalid internal maintenance origin')
  }
  const url = new URL('/maintenance', origin)
  if (scope === 'site') url.searchParams.set('site', '1')
  else url.searchParams.set('section', scope)
  return url
}

function presentationCookies(req: NextRequest) {
  const theme = req.cookies.get('theme')?.value
  const lang = req.cookies.get('lang')?.value
  return [
    theme === 'light' || theme === 'dark' ? `theme=${theme}` : '',
    lang && /^[a-z]{2}(?:-[a-zA-Z]{2,4})?$/.test(lang) ? `lang=${lang}` : '',
    req.cookies.get('mobocom-low-data')?.value === '1' ? 'mobocom-low-data=1' : '',
  ].filter(Boolean).join('; ')
}

/** Reuse the maintenance SSR document, with an explicit status on the public response. */
export async function maintenanceResponse(req: NextRequest, scope: 'site' | MaintenanceSectionId, retryAfter: number) {
  const headers = { 'content-type': HTML, 'cache-control': 'no-store', 'retry-after': String(retryAfter), 'x-robots-tag': 'noindex' }
  const response = (body: BodyInit | null) => new Response(body, { status: 503, headers })
  if (req.method === 'HEAD') return { notice: response(null), renderedNonce: null }
  try {
    const cookie = presentationCookies(req)
    const rendered = await fetch(noticeUrl(scope), {
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8_000),
      headers: { accept: HTML, 'accept-encoding': 'identity', ...(cookie ? { cookie } : {}) },
    })
    const renderedNonce = nonceOf(rendered.headers.get('content-security-policy'))
    if (rendered.ok && renderedNonce && rendered.headers.get('content-type')?.startsWith('text/html')) {
      return { notice: response(rendered.body), renderedNonce }
    }
    await rendered.body?.cancel()
  } catch { /* Maintenance remains closed if rendering is temporarily unavailable. */ }
  return {
    notice: response(`<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${DEFAULT_TITLE}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#101221;color:#f5f2ff;font:1rem/2 system-ui}main{box-sizing:border-box;width:min(34rem,calc(100% - 2rem));padding:2rem;border:1px solid #44435e;border-radius:1.5rem;background:#1a1b30}h1{line-height:1.6}a{color:#c6bbff}:focus-visible{outline:2px solid #c6bbff;outline-offset:4px}</style><main><h1>${DEFAULT_TITLE}</h1><p>${DEFAULT_MESSAGE}</p><a href="/">بازگشت به صفحهٔ اصلی</a></main></html>`),
    renderedNonce: null,
  }
}
