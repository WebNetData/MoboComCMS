import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { requireUser } from '@/modules/identity/server/access'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { buyerStoreAccess } from '@/modules/store/server/http/line-delivery'
import { StoreError } from '@/modules/store/domain/store'
import { decideInputAmendment, orderInputAmendments, requestInputAmendment } from '@/modules/store/server/input-amendments'

type Context = { params: Promise<{ id: string }> }
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' } })
const idOf = (value: string) => { const id = Number(value); if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw new StoreError('شناسهٔ سفارش معتبر نیست', 404); return id }
async function handle(req: NextRequest, context: Context, staff: boolean, write: boolean) {
  if (write && (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host))) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const guard = staff ? await adminGuard(req, 'store', ['orders.manage', 'store.orders.handle']) : null
  if (guard && 'response' in guard) return guard.response
  const actor = guard && 'admin' in guard ? guard.admin : await requireUser(req)
  if (!actor) return reply({ error: 'ابتدا وارد حساب شوید' }, 401)
  if (!staff) { const denied = await buyerStoreAccess(actor.id); if (denied) return denied }
  if (!(await rateLimitStrict(`store:input-amendments:${staff ? 'staff' : 'buyer'}:${actor.id}:${write ? 'write' : 'read'}`, write ? 20 : 60, 60000)).ok) return reply({ error: 'کمی بعد دوباره تلاش کنید' }, 429)
  try {
    const orderId = idOf((await context.params).id)
    if (!await db.user.count({ where: { id: actor.id, status: 'ACTIVE', erasedAt: null } })) return reply({ error: 'حساب در دسترس نیست' }, 401)
    const access = guard && 'admin' in guard ? { actorId: actor.id, manager: guard.admin.roleId == null || !!guard.admin.permissions?.includes('orders.manage') } : { userId: actor.id }
    if (!write) return reply(await orderInputAmendments(orderId, access))
    const body = await readJsonObject(req, 16384)
    const allowed = body.action === 'REQUEST' && !staff ? ['action', 'lineId', 'inputVersion', 'requestKey', 'reason', 'changes'] : ['action', 'id', 'version']
    if (Object.keys(body).some(key => !allowed.includes(key))) throw new StoreError('فیلد اضافی در درخواست مجاز نیست')
    if (body.action === 'REQUEST' && !staff) return reply(await requestInputAmendment(actor.id, orderId, body))
    return reply(await decideInputAmendment(req, staff ? { actor: { id: actor.id, email: String(actor.email || '') } } : { userId: actor.id }, orderId, body))
  } catch (error) {
    if (error instanceof StoreError || error instanceof JsonBodyError) return reply({ error: error.message, code: error instanceof StoreError ? error.code : 'INVALID_JSON' }, error.status)
    if (error && typeof error === 'object' && 'code' in error && ['P2002', 'P2034'].includes(String(error.code))) return reply({ error: 'درخواست هم‌زمان تغییر کرد؛ تازه کنید', code: 'INPUT_AMENDMENT_CHANGED' }, 409)
    throw error
  }
}
export const GET_buyer = (req: NextRequest, context: Context) => handle(req, context, false, false)
export const POST_buyer = (req: NextRequest, context: Context) => handle(req, context, false, true)
export const GET_staff = (req: NextRequest, context: Context) => handle(req, context, true, false)
export const POST_staff = (req: NextRequest, context: Context) => handle(req, context, true, true)
