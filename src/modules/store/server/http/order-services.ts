import type { NextRequest } from 'next/server'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { requireUser } from '@/modules/identity/server/access'
import { moduleGuard } from '@/extensions/server/modules'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { StoreError } from '@/modules/store/domain/store'
import { changeOrderCharge, changeOrderCase, readOrderServices } from '@/modules/store/server/order-services'

type Context = { params: Promise<{ id: string }> }
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })
async function handle(req: NextRequest, { params }: Context, staff: boolean) {
  const write = req.method === 'POST'
  if (write && (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host))) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const disabled = await moduleGuard('store'); if (disabled) return disabled
  let actor
  if (staff) { const guard = await adminGuard(req, 'store', ['orders.manage', 'store.orders.handle']); if ('response' in guard) return guard.response; actor = guard.admin }
  else actor = await requireUser(req)
  if (!actor) return reply({ error: 'ابتدا وارد حساب شوید' }, 401)
  try {
    if (!(await rateLimitStrict(`store:services:${actor.id}`, write ? 40 : 180, 60000)).ok) return reply({ error: 'کمی بعد تلاش کنید' }, 429)
    const id = Number((await params).id)
    if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw new StoreError('شناسه سفارش معتبر نیست')
    if (!write) return reply(await readOrderServices(id, actor, staff))
    const input = await readJsonObject(req, 16_384)
    return reply(await (['open-case', 'case', 'replace-code'].includes(String(input.action)) ? changeOrderCase : changeOrderCharge)(req, actor, id, staff, input))
  } catch (error) {
    if (error instanceof StoreError || error instanceof JsonBodyError) return reply({ error: error.message }, error.status)
    if (error && typeof error === 'object' && 'code' in error && ['P2002', 'P2034'].includes(String(error.code))) return reply({ error: 'سفارش هم‌زمان تغییر کرد؛ تازه کنید' }, 409)
    throw error
  }
}
export const adminOrderServices = (req: NextRequest, context: Context) => handle(req, context, true)
export const customerOrderServices = (req: NextRequest, context: Context) => handle(req, context, false)
