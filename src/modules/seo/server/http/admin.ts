import { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { auditAdmin } from '@/platform/audit/server'
import { sectionSettingsSaveWith } from '@/modules/settings/server/http/section-history'
import { sectionSettingsRevision } from '@/modules/settings/server/section-history'
import { requirePerm } from '@/modules/identity/server/access'
import sitemap from '@/modules/site/server/pages/sitemap'
import { getSeoConfig, saveSeoConfig } from '@/modules/seo/server/config'
import { runSeoAudit } from '@/modules/seo/server/audit'
import { runEditionAudit } from '@/modules/seo/server/edition-audit'
import { scheduledMarkupOverview } from '@/modules/seo/server/scheduled-markup'
import { readSearchConsole } from '@/modules/seo/server/search-console'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { runSeoDuplicateBodyAudit, runSeoLinkAudit, runSeoOrphanPageAudit } from '@/modules/seo/server/link-audit'
import { runSeoLinkStructure } from '@/modules/seo/server/link-structure'
import { submitIndexNow } from '@/modules/seo/server/indexnow'

const guard = (req: NextRequest) => requirePerm(req, 'settings.manage')

export async function GET(req: NextRequest) {
  const response = await readAdminSeo(req)
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

async function readAdminSeo(req: NextRequest) {
  if (!await guard(req)) return err('forbidden', 403)
  const params = req.nextUrl.searchParams
  try {
    if (params.get('view') === 'editions') {
      const report = await runEditionAudit(params)
      return report ? ok({ report }) : err('زبان، بخش یا بازهٔ انتخاب‌شده در دسترس نیست.')
    }
    if (params.get('view') === 'links') {
      return ok({ audit: await runSeoLinkAudit(params, undefined, req.signal) })
    }
    if (params.get('view') === 'link-structure') {
      const result = await runSeoLinkStructure(params, req.signal)
      return ok({ audit: { issues: [], issuePage: 1, issuePages: 1, issueTotal: 0, limitedSections: [], ...result } })
    }
    if (params.get('view') === 'duplicate-bodies') return ok({ audit: await runSeoDuplicateBodyAudit(params, undefined, req.signal) })
    if (params.get('view') === 'orphan-pages') return ok({ audit: await runSeoOrphanPageAudit(params, undefined, req.signal) })
    if (params.get('view') === 'issues') return ok({ audit: await runSeoAudit(params) })
    const [config, audit, markup] = await Promise.all([getSeoConfig(), runSeoAudit(params), scheduledMarkupOverview()])
    return ok({ config, audit, ...markup, settingsRevision: sectionSettingsRevision(config) })
  } catch {
    return err('بررسی محتوای سئو انجام نشد. دوباره تلاش کنید.', 500)
  }
}

export async function PUT(req: NextRequest) {
  const admin = await guard(req)
  if (!admin) return err('forbidden', 403)
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') return err('invalid body')
  return sectionSettingsSaveWith(req, admin, (context) => saveSeoConfig(body, context), (config) => ({ config }))
}

/** POST { action: 'submit-all' } sends every sitemap URL to IndexNow; { action: 'submit', urls } a list. */
export async function POST(req: NextRequest) {
  const admin = await guard(req)
  if (!admin) return err('forbidden', 403)
  const body = await req.json().catch(() => null)
  if (body?.action === 'read-search-console') {
    const limit = await rateLimitStrict(`seo:search-console:${admin.id}`, 5, 60_000)
    const response = limit.ok ? ok({ searchConsole: await readSearchConsole() }) : err('مدتی بعد دوباره تلاش کنید.', 429)
    if (!limit.ok) response.headers.set('Retry-After', String(limit.retryAfter))
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  }
  const urls = body?.action === 'submit-all'
    ? (await sitemap()).map((entry) => entry.url)
    : Array.isArray(body?.urls) ? body.urls.filter((url: unknown) => typeof url === 'string').slice(0, 1000) : []
  if (!urls.length) return err('no urls to submit')
  const entry = await submitIndexNow(urls, { force: true })
  if (!entry) return err('IndexNow فقط روی سایتی با نشانی https واقعی کار می‌کند (نشانی سایت را در تنظیمات بررسی کنید)', 400)
  await auditAdmin({ req, actor: admin, action: 'seo.indexnow.submit', targetType: 'seo', targetId: 'indexnow', metadata: { count: entry.count, status: entry.status } })
  return ok({ entry })
}
