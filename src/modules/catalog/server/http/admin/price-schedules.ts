import type { NextRequest } from 'next/server'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { PriceScheduleError } from '@/modules/catalog/domain/price-schedules'
import { inspectPriceSchedules, createPriceSchedule, cancelPriceSchedule } from '@/modules/catalog/server/price-schedules'

const reply = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })
type Context = { params: Promise<{ id: string }> }
async function route(req: NextRequest, { params }: Context) {
  if (req.method !== 'GET' && (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host))) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const guard = await adminGuard(req, 'store', ['cms.products'])
  if ('response' in guard) return guard.response
  try {
    if (!(await rateLimitStrict(`catalog:price-schedule:${req.method === 'GET' ? 'read' : 'write'}:${guard.admin.id}`, req.method === 'GET' ? 120 : 20, 60000)).ok) return reply({ error: 'کمی بعد تلاش کنید' }, 429)
    const id = Number((await params).id)
    if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw new PriceScheduleError('محصول پیدا نشد', 404)
    if (req.method === 'GET') return reply(await inspectPriceSchedules(id))
    const input = await readJsonObject(req, 8192)
    return reply(req.method === 'POST' ? await createPriceSchedule(req, id, input) : await cancelPriceSchedule(req, id, input))
  } catch (error) {
    if (error instanceof PriceScheduleError || error instanceof JsonBodyError) return reply({ error: error.message }, error.status)
    if (error && typeof error === 'object' && 'code' in error && ['P2002', 'P2034'].includes(String(error.code))) return reply({ error: 'برنامه هم‌زمان تغییر کرد؛ اطلاعات را تازه کنید' }, 409)
    throw error
  }
}
export { route as GET, route as POST, route as DELETE }
