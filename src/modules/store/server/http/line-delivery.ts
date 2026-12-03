import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { moduleGuard } from '@/extensions/server/modules'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { requireUser } from '@/modules/identity/server/access'
import { userOpensSection } from '@/modules/account/server/section-access'
import { sectionClosedFor } from '@/modules/account/server/maintenance-access'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { StoreError } from '@/modules/store/domain/store'
import { customerOrderLineDeliveries, completeOrderLine, correctOrderLine, linePrerequisites, setLinePrerequisite } from '@/modules/store/server/line-delivery'

const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })
const idOf = (raw: string) => { const id = Number(raw); if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw new StoreError('شناسه معتبر نیست', 404); return id }
const failure = (error: unknown) => {
  if (error instanceof StoreError || error instanceof JsonBodyError) return reply({ error: error.message }, error.status)
  if (error && typeof error === 'object' && 'code' in error && ['P2002', 'P2034'].includes(String(error.code))) return reply({ error: 'نتیجه هم‌زمان ثبت شد؛ صفحه را تازه کنید' }, 409)
  if (error instanceof Error && /STORE_DELIVERY_KEY/.test(error.message)) return reply({ error: 'کلید رمزنگاری فروشگاه تنظیم نشده است' }, 503)
  throw error
}
export async function buyerStoreAccess(userId: number) {
  const off = await moduleGuard('store'); if (off) return off
  if (!await userOpensSection('store', userId) || await sectionClosedFor('store', userId)) return reply({ error: 'دسترسی به فروشگاه در حال حاضر بسته است' }, 403)
  return null
}
type Context = { params: Promise<{ id: string; lineId: string }> }
export async function GET_buyer(req: NextRequest, { params }: Context) {
  try {
    const actor = await requireUser(req); if (!actor) return reply({ error: 'ابتدا وارد حساب شوید' }, 401)
    const denied = await buyerStoreAccess(actor.id); if (denied) return denied
    if (!(await rateLimitStrict(`store:line-read:${actor.id}`, 120, 60000)).ok) return reply({ error: 'کمی بعد دوباره تلاش کنید' }, 429)
    const { id, lineId } = await params
    const line = (await customerOrderLineDeliveries(actor.id, idOf(id), true, db, req.nextUrl.searchParams.has('version') ? { lineId: idOf(lineId), version: idOf(req.nextUrl.searchParams.get('version') || '') } : undefined)).find(row => row.lineId === idOf(lineId))
    return line ? reply({ line }) : reply({ error: 'محصول سفارش پیدا نشد' }, 404)
  } catch (error) { return failure(error) }
}
export async function GET_admin(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await adminGuard(req, 'store', ['orders.manage', 'store.orders.handle']); if ('response' in guard) return guard.response
  try {
    const id = idOf((await params).id), manager = guard.admin.roleId == null || !!guard.admin.permissions?.includes('orders.manage')
    const order = await db.order.findFirst({ where: { id, ...(!manager ? { assigneeId: guard.admin.id, status: 'PAID' } : {}) }, select: { userId: true, assigneeId: true } })
    if (!order?.userId) return reply({ lines: [], editable: false })
    const [lines, prerequisites] = await Promise.all([
      customerOrderLineDeliveries(order.userId, id),
      linePrerequisites(id, manager),
    ])
    return reply({ lines, prerequisites, editable: manager || order.assigneeId === guard.admin.id })
  } catch (error) { return failure(error) }
}
export async function GET_admin_line(req: NextRequest, { params }: Context) {
  const guard = await adminGuard(req, 'store', ['orders.manage', 'store.orders.handle']); if ('response' in guard) return guard.response
  try {
    if (!(await rateLimitStrict(`store:line-staff-read:${guard.admin.id}`, 60, 60000)).ok) return reply({ error: 'کمی بعد دوباره تلاش کنید' }, 429)
    const { id, lineId } = await params, orderId = idOf(id)
    const manager = guard.admin.roleId == null || !!guard.admin.permissions?.includes('orders.manage')
    const order = await db.order.findFirst({ where: { id: orderId, ...(!manager ? { assigneeId: guard.admin.id, status: 'PAID' } : {}) }, select: { userId: true } })
    if (!order?.userId) return reply({ error: 'تحویل پیدا نشد' }, 404)
    const line = (await customerOrderLineDeliveries(order.userId, orderId, true)).find(row => row.lineId === idOf(lineId))
    return line?.canAccess ? reply({ line }) : reply({ error: 'تحویل در دسترس نیست' }, 404)
  } catch (error) { return failure(error) }
}

export async function PATCH_admin(req: NextRequest, { params }: Context) {
  if (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host)) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const guard = await adminGuard(req, 'store', ['orders.manage', 'store.orders.handle']); if ('response' in guard) return guard.response
  try {
    if (!(await rateLimitStrict(`store:line-correct:${guard.admin.id}`, 30, 60000)).ok) return reply({ error: 'کمی بعد دوباره تلاش کنید' }, 429)
    const { id, lineId } = await params
    const input = await readJsonObject(req, 65536)
    if (input.action === 'save-prerequisite') {
      return reply(await setLinePrerequisite(req, guard.admin, idOf(id), idOf(lineId), input))
    }
    const line = await correctOrderLine(req, guard.admin, idOf(id), idOf(lineId), input)
    return reply({ line })
  } catch (error) { return failure(error) }
}

export async function POST_admin(req: NextRequest, { params }: Context) {
  if (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host)) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const guard = await adminGuard(req, 'store', ['orders.manage', 'store.orders.handle']); if ('response' in guard) return guard.response
  try {
    if (!(await rateLimitStrict(`store:line-complete:${guard.admin.id}`, 30, 60000)).ok) return reply({ error: 'کمی بعد دوباره تلاش کنید' }, 429)
    const { id, lineId } = await params
    const line = await completeOrderLine(req, guard.admin, idOf(id), idOf(lineId), await readJsonObject(req, 65536))
    return reply({ line })
  } catch (error) { return failure(error) }
}
