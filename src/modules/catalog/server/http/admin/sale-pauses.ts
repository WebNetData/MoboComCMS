import type { NextRequest } from 'next/server'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { JsonBodyError, readJsonObject } from '@/platform/http/read-json'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { SalePauseError } from '@/modules/catalog/domain/sale-pauses'
import { changeSalePause, inspectSalePauses } from '@/modules/catalog/server/sale-pauses'

type Context = { params: Promise<{ id: string }> }
const reply = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })

async function route(req: NextRequest, { params }: Context) {
  const write = req.method === 'POST'
  const origin = req.headers.get('origin')
  if (write && (!origin || !originIsThisSite(origin, req.headers.get('host') || req.nextUrl.host))) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const guard = await adminGuard(req, 'store', ['cms.products'])
  if ('response' in guard) return guard.response
  const id = Number((await params).id)
  if (!Number.isSafeInteger(id) || id < 1 || id > 2_147_483_647) return reply({ error: 'محصول پیدا نشد' }, 404)
  if (!(await rateLimitStrict(`catalog:sale-pauses:${write ? 'write' : 'read'}:${guard.admin.id}`, write ? 20 : 120, 60000)).ok) return reply({ error: 'کمی بعد تلاش کنید' }, 429)
  try {
    return reply(write ? await changeSalePause(req, id, await readJsonObject(req, 4096)) : await inspectSalePauses(id))
  } catch (error) {
    if (error instanceof SalePauseError || error instanceof JsonBodyError) return reply({ error: error.message }, error.status)
    if (error && typeof error === 'object' && 'code' in error && ['P2002', 'P2034'].includes(String(error.code))) return reply({ error: 'تنظیم فروش هم‌زمان تغییر کرد' }, 409)
    throw error
  }
}

export { route as GET, route as POST }
