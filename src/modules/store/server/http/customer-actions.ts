import type { NextRequest } from 'next/server'
import { requireUser } from '@/modules/identity/server/access'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { customerOrderActions } from '@/modules/store/server/customer-actions'
import { renderServiceCompletionReport, serviceCompletionReport } from '@/modules/store/server/completion-report'
import { buyerStoreAccess } from '@/modules/store/server/http/line-delivery'

type Context = { params: Promise<{ id: string }> }
const privateHeaders = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' }
const error = (message: string, status: number) => Response.json({ error: message }, { status, headers: privateHeaders })

async function buyerRequest(req: NextRequest, context: Context, kind: 'actions' | 'completion-report') {
  const actor = await requireUser(req)
  if (!actor) return { response: error('ابتدا وارد حساب شوید', 401) }
  const denied = await buyerStoreAccess(actor.id)
  if (denied) return { response: denied }
  if (!(await rateLimitStrict(`store:${kind}:${actor.id}`, 60, 60_000)).ok) return { response: error('کمی بعد دوباره تلاش کنید', 429) }
  const id = Number((await context.params).id)
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) return { response: error('سفارش پیدا نشد', 404) }
  return { id, userId: actor.id }
}

export async function GET_customer_actions(req: NextRequest, context: Context) {
  const access = await buyerRequest(req, context, 'actions')
  if (access.response) return access.response
  const actions = (await customerOrderActions(access.userId, access.id)).get(access.id) || []
  return Response.json({ actions }, { headers: privateHeaders })
}

export async function GET_customer_completion_report(req: NextRequest, context: Context) {
  const access = await buyerRequest(req, context, 'completion-report')
  if (access.response) return access.response
  const report = await serviceCompletionReport(access.userId, access.id)
  if (!report) return error('گزارش انجام خدمت پیدا نشد', 404)
  return new Response(renderServiceCompletionReport(report), { headers: {
    ...privateHeaders,
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Disposition': `attachment; filename="mobocom-service-${access.id}.html"`,
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  } })
}
