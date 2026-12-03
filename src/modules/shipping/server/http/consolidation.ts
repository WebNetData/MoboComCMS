import type { NextRequest } from 'next/server'
import { buyerStoreAccess } from '@/modules/store/server/http/line-delivery'
import { requirePerm, requireUser } from '@/modules/identity/server/access'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { auditAdminStrict } from '@/platform/audit/server'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { JsonBodyError, readJsonObject } from '@/platform/http/read-json'
import { ShippingError } from '@/modules/shipping/domain/shipping'
import { closeShipmentConsolidation, customerConsolidation, listConsolidationRequests, requestShipmentConsolidation } from '../carriers/consolidation'

type Context = { params: Promise<{ id: string }> }
const reply = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })

function idOf(raw: unknown) {
  const id = typeof raw === 'number' || typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : 0
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw new ShippingError('شناسهٔ درخواست معتبر نیست', 400)
  return id
}

async function respond(req: NextRequest, action: () => Promise<Response>) {
  if (req.method === 'POST' && (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host))) {
    return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  }
  try { return await action() } catch (error) {
    if (error instanceof ShippingError || error instanceof JsonBodyError) return reply({ error: error.message }, error.status)
    if (error && typeof error === 'object' && 'code' in error && ['P2002', 'P2034'].includes(String(error.code))) {
      return reply({ error: 'درخواست هم‌زمان تغییر کرد؛ وضعیت را دوباره بررسی کنید' }, 409)
    }
    throw error
  }
}

async function customer(req: NextRequest, { params }: Context) {
  return respond(req, async () => {
    const user = await requireUser(req)
    if (!user) return reply({ error: 'ابتدا وارد حساب شوید' }, 401)
    const denied = await buyerStoreAccess(user.id)
    if (denied) return denied
    const read = req.method === 'GET'
    if (!(await rateLimitStrict(`shipping:consolidation:${read ? 'read' : 'write'}:${user.id}`, read ? 70 : 12, 60000)).ok) {
      return reply({ error: 'کمی بعد تلاش کنید' }, 429)
    }
    const orderId = idOf((await params).id)
    if (read) return reply(await customerConsolidation(orderId, user.id))
    const input = await readJsonObject(req, 4096)
    const authorize = async (tx: NonNullable<Parameters<typeof requireUser>[1]>) => {
      if ((await requireUser(req, tx))?.id !== user.id) throw new ShippingError('دسترسی فعلی کافی نیست', 403)
    }
    if (input.action === 'request') return reply({ request: await requestShipmentConsolidation(orderId, user.id, input, authorize) })
    if (input.action === 'withdraw') return reply({ request: await closeShipmentConsolidation({
      orderId, groupId: idOf(input.id), version: idOf(input.version), actorId: user.id, role: 'buyer', authorize,
    }) })
    throw new ShippingError('عملیات ارسال مشترک معتبر نیست')
  })
}

async function manager(req: NextRequest, { params }: Context) {
  return respond(req, async () => {
    const access = await adminGuard(req, 'store', ['orders.manage'])
    if ('response' in access) return access.response
    if (!(await rateLimitStrict(`shipping:consolidation:manager:${access.admin.id}`, 70, 60000)).ok) return reply({ error: 'کمی بعد تلاش کنید' }, 429)
    const orderId = idOf((await params).id)
    if (req.method === 'GET') return reply({ requests: await listConsolidationRequests(orderId) })
    const input = await readJsonObject(req, 4096)
    if (input.action !== 'reject') throw new ShippingError('عملیات ارسال مشترک معتبر نیست')
    const groupId = idOf(input.id)
    return reply({ request: await closeShipmentConsolidation({
      orderId, groupId, version: idOf(input.version), actorId: access.admin.id, role: 'manager',
      authorize: async tx => {
        if ((await requirePerm(req, 'orders.manage', tx))?.id !== access.admin.id) throw new ShippingError('دسترسی فعلی کافی نیست', 403)
      },
      audit: tx => auditAdminStrict({ req, actor: access.admin, action: 'shipping.consolidation.reject', targetType: 'shipmentConsolidation', targetId: groupId }, tx),
    }) })
  })
}

export { customer as GET_customer, customer as POST_customer, manager as GET_manager, manager as POST_manager }
