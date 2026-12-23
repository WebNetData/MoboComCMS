import { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { clientIp, rateLimitHit } from '@/platform/http/rate-limit'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { recordPageview, recordStoreFunnelEvent } from '@/modules/analytics/server/collect'
import { analyticsDashboard } from '@/modules/analytics/server/dashboard'
import { dashboardPerformance } from '@/modules/analytics/server/dashboard-performance'
import { storeFunnelInput } from '@/modules/analytics/domain/store-funnel'
import { storeFunnelCsv, storeFunnelReport } from '@/modules/analytics/server/store-funnel-report'
import { isModuleEnabled, moduleGuard } from '@/extensions/server/modules'
import { logEvent } from '@/platform/observability/logger'
import { currentAdminHasPermission } from '@/modules/identity/server/access'
import { storeCampaignReport } from '@/modules/analytics/server/store-campaign-report'
import { demandPriority } from '@/modules/analytics/server/demand-priority'
import { recordStoreVariant, storeCheckoutDevice } from '@/modules/analytics/server/store-funnel-collection'

/** POST /api/analytics/collect — text/plain JSON { p: path, r: referrer, u: utm_source } from sendBeacon. */
export async function POST_collect(req: NextRequest) {
  if (!rateLimitHit(`analytics:${clientIp(req.headers)}`, 120, 60_000).ok) return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
  const text = (await req.text().catch(() => '')).slice(0, 2000)
  let body: { p?: unknown; r?: unknown; u?: unknown; e?: unknown; product?: unknown; missing?: unknown } = {}
  try { body = JSON.parse(text) } catch { return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } }) }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
  if (body.e === 'store.variant') {
    if (await storeCheckoutDevice(req.headers)) await recordStoreVariant(req.headers, body.product).catch(error => {
      logEvent('error', 'analytics.collection_failed', { phase: 'store-variant', errorName: error instanceof Error ? error.name : 'unknown' })
    })
    return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
  }
  if (body.e === 'store.cart' || body.e === 'store.checkout') {
    await recordStoreFunnelEvent(body.e === 'store.cart' ? 'cart' : 'checkout', req.headers).catch(error => {
      logEvent('error', 'analytics.collection_failed', { phase: 'store-funnel', errorName: error instanceof Error ? error.name : 'unknown' })
    })
    return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
  }
  await recordPageview({ path: body.p, missing: body.missing === true, referrer: body.r, utm: body.u, headers: req.headers, host: req.headers.get('host') || '' }).catch(error => {
    logEvent('error', 'analytics.collection_failed', { phase: 'pageview', errorName: error instanceof Error ? error.name : 'unknown' })
  })
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
}

/** GET /api/admin/analytics?days=30 */
export async function GET_admin(req: NextRequest) {
  const funnel = req.nextUrl.searchParams.get('funnel')
  const detail = funnel === '1' || funnel === 'csv'
  const campaigns = req.nextUrl.searchParams.get('campaigns') === '1'
  const g = await adminGuard(req, 'analytics', detail || campaigns ? ['analytics.view'] : ['analytics.view', 'dashboard.view'])
  const performance = !detail && !campaigns && req.nextUrl.searchParams.get('view') === 'performance'
  if (performance) {
    const includeNetStoreSales = !('response' in g) && currentAdminHasPermission(g.admin, 'orders.manage')
      && await isModuleEnabled('store')
    const response = 'response' in g ? g.response : await dashboardPerformance(new Date(), includeNetStoreSales).then(
      report => ok({ ...report, memberId: g.admin.id }),
      error => {
        logEvent('error', 'analytics.dashboard_performance_failed', { errorName: error instanceof Error ? error.name : 'unknown' })
        return err('آمار مقایسه در دسترس نیست', 503)
      },
    )
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  }
  if ('response' in g) return g.response
  const days = Number(req.nextUrl.searchParams.get('days'))
  if (![7, 30, 90].includes(days) && req.nextUrl.searchParams.has('days')) return err('invalid range')
  if (campaigns) {
    if (!currentAdminHasPermission(g.admin, 'orders.manage')) return err('دسترسی مدیریت سفارش لازم است', 403)
    const off = await moduleGuard('store')
    if (off) return off
    const page = Number(req.nextUrl.searchParams.get('page') ?? 1)
    if (!Number.isSafeInteger(page) || page < 1 || page > 1_000_000) return err('شمارهٔ صفحه معتبر نیست')
    return Response.json(await storeCampaignReport(days || 30, new Date(), page), { headers: { 'cache-control': 'private, no-store' } })
  }
  if (detail) {
    const off = await moduleGuard('store')
    if (off) return off
    const input = storeFunnelInput(req.nextUrl.searchParams)
    if (!input) return err('فیلترهای گزارش معتبر نیست')
    const report = await storeFunnelReport(days || 30, input)
    if (funnel === 'csv') return new Response(storeFunnelCsv(report), { headers: {
      'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="store-funnel-page.csv"', 'cache-control': 'private, no-store',
    } })
    return Response.json(report, { headers: { 'cache-control': 'private, no-store' } })
  }
  const canView = currentAdminHasPermission(g.admin, 'analytics.view')
  const canViewStoreFunnel = canView && await isModuleEnabled('store')
  const [dashboard, priority] = await Promise.all([
    analyticsDashboard(days || 30),
    canView ? demandPriority(req, days || 30).catch(() => null) : undefined,
  ])
  return Response.json({ ...dashboard, demandPriority: priority, canViewStoreFunnel, canViewCampaigns: canViewStoreFunnel && currentAdminHasPermission(g.admin, 'orders.manage') },
    { headers: { 'cache-control': 'private, no-store' } })
}
