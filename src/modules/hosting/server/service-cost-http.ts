import type { NextRequest } from 'next/server'
import { serviceCostPeriods } from '@/modules/hosting/domain/service-costs'
import { cloudWorkspaceUser, CloudWorkspaceError } from '@/modules/hosting/server/workspace-access'
import { hostingServiceCostReport } from '@/modules/hosting/server/service-costs'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { err, ok } from '@/platform/http/response'

export async function GET_serviceCosts(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await cloudWorkspaceUser(req)
    const { id } = await params
    const serviceId = Number(id)
    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(serviceId) || serviceId > 2_147_483_647) return err('سرویس پیدا نشد', 404)
    const query = req.nextUrl.searchParams
    const period = serviceCostPeriods.find(value => value === (query.get('period') ?? 'all'))
    const rawPage = query.get('page') ?? '1'
    const page = Number(rawPage)
    if (!period || !/^[1-9]\d*$/.test(rawPage) || !Number.isSafeInteger(page) || page > 2_147_483_647) {
      return err('بازه یا شمارهٔ صفحه معتبر نیست', 400)
    }
    if (!(await rateLimitStrict(`hosting:cost-report:${user.id}`, 30, 60_000)).ok) {
      return err('کمی بعد دوباره تلاش کنید', 429)
    }
    const report = await hostingServiceCostReport(user.id, serviceId, period, page)
    if (!report) return err('سرویس پیدا نشد', 404)
    const response = ok(report)
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  } catch (error) {
    if (error instanceof CloudWorkspaceError) return err(error.message, error.status)
    throw error
  }
}
