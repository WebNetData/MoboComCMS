import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { requireUser } from '@/modules/identity/server/access'
import { buyerStoreAccess } from '@/modules/store/server/http/line-delivery'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { ORDER_CONVERSATION_SCOPE } from '@/modules/store/server/order-conversation/scope'
import { markOrderMessagesViewed } from '@/modules/support/server/message-receipts'
import { StoreError } from '@/modules/store/domain/store'

const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })
type Context = { params: Promise<{ id: string }> }
async function viewed(req: NextRequest, { params }: Context, staff: boolean) {
  if (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host)) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const guard = staff ? await adminGuard(req, 'store', ['orders.manage', 'store.orders.handle']) : null
  if (guard && 'response' in guard) return guard.response
  const actor = guard && 'admin' in guard ? guard.admin : await requireUser(req)
  if (!actor) return reply({ error: 'ابتدا وارد حساب شوید' }, 401)
  if (!staff) { const denied = await buyerStoreAccess(actor.id); if (denied) return denied }
  try {
    if (!(await rateLimitStrict(`store:message-view:${actor.id}`, 120, 60000)).ok) return reply({ error: 'کمی بعد تلاش کنید' }, 429)
    const id = Number((await params).id), body = await readJsonObject(req, 4096)
    if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw new StoreError('سفارش پیدا نشد', 404)
    if (!Array.isArray(body.messageIds) || !body.messageIds.length || body.messageIds.length > 100 || body.messageIds.some(value => !Number.isSafeInteger(value) || Number(value) < 1 || Number(value) > 2147483647)) throw new StoreError('شناسهٔ پیام‌ها معتبر نیست', 422)
    const ids = [...new Set(body.messageIds as number[])]
    return reply(await db.$transaction(async tx => {
      // Same row as assignment/financial erasure; locking alone writes no order/workflow fact.
      if (/^postgres(?:ql)?:/i.test(process.env.DATABASE_URL || '')) await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${id} FOR UPDATE`
      const order = await tx.order.findFirst({ where: { id, ...ORDER_CONVERSATION_SCOPE, status: 'PAID', invoice: { is: { status: 'PAID' } }, user: { is: { status: 'ACTIVE', erasedAt: null } }, productDelivery: { is: { status: { notIn: ['CANCELLED', 'RETURNED'] } } }, ...(staff ? { assigneeId: actor.id } : { userId: actor.id }) }, select: { userId: true, invoice: { select: { userId: true } } } })
      if (!order?.userId || order.invoice?.userId !== order.userId) throw new StoreError('سفارش در دسترس نیست', 404)
      const receipts = await markOrderMessagesViewed(tx, { orderId: id, userId: order.userId }, staff, ids)
      if (!receipts) throw new StoreError('پیام‌ها متعلق به این گفت‌وگو نیستند', 422)
      return { receipts: receipts.map(row => ({ id: row.id, viewedAt: row.recipientViewedAt?.toISOString() || null })) }
    }))
  } catch (error) {
    if (error instanceof StoreError || error instanceof JsonBodyError) return reply({ error: error.message }, error.status)
    throw error
  }
}
export const POST_buyer = (req: NextRequest, context: Context) => viewed(req, context, false)
export const POST_staff = (req: NextRequest, context: Context) => viewed(req, context, true)
