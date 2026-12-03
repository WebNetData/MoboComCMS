import type { NextRequest } from 'next/server'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { requireUser } from '@/modules/identity/server/access'
import { moduleGuard } from '@/extensions/server/modules'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { StoreError } from '@/modules/store/domain/store'
import { SecureRequestInputError } from '@/modules/store/domain/secure-request'
import { adminSecureRequestContext, answerSecureInput, cancelSecureInput, changeInputReadiness, consumeSecureInput, customerSecureRequestContext, requestSecureInput } from '@/modules/store/server/secure-requests'

type Context = { params: Promise<{ id: string }> }
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })
const idOf = (raw: unknown) => { const id = Number(raw); return Number.isSafeInteger(id) && id > 0 && id <= 2_147_483_647 ? id : 0 }
const failure = (error: unknown) => {
  if (error instanceof StoreError || error instanceof SecureRequestInputError || error instanceof JsonBodyError) return reply({ error: error.message, code: 'code' in error ? error.code : undefined }, error.status)
  if (error && typeof error === 'object' && ['P2002', 'P2034'].includes(String((error as { code?: unknown }).code))) return reply({ error: 'درخواست هم‌زمان تغییر کرد؛ صفحه را تازه کنید', code: 'CONFLICT' }, 409)
  throw error
}
const localOrigin = (req: NextRequest) => !!req.headers.get('origin') && originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host)

export async function GET_admin(req: NextRequest, context: Context) {
  const off = await moduleGuard('store'); if (off) return off
  const guard = await adminGuard(req, 'store', ['orders.manage', 'store.orders.handle']); if ('response' in guard) return guard.response
  const orderId = idOf((await context.params).id)
  if (!orderId) return reply({ error: 'شناسه سفارش معتبر نیست' }, 400)
  if (!(await rateLimitStrict(`store:secure-requests:read:${guard.admin.id}`, 60, 60_000)).ok) return reply({ error: 'کمی بعد دوباره تلاش کنید' }, 429)
  try { return reply(await adminSecureRequestContext(orderId, guard.admin.id, { actorId: guard.admin.id, manager: guard.admin.roleId == null || !!guard.admin.permissions?.includes('orders.manage') })) }
  catch (error) { return failure(error) }
}

export async function POST_admin(req: NextRequest, context: Context) {
  const off = await moduleGuard('store'); if (off) return off
  if (!localOrigin(req)) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const guard = await adminGuard(req, 'store', ['orders.manage', 'store.orders.handle']); if ('response' in guard) return guard.response
  const orderId = idOf((await context.params).id)
  if (!orderId) return reply({ error: 'شناسه سفارش معتبر نیست' }, 400)
  if (!(await rateLimitStrict(`store:secure-requests:write:${guard.admin.id}`, 30, 60_000)).ok) return reply({ error: 'تعداد درخواست‌ها زیاد است؛ کمی بعد تلاش کنید' }, 429)
  try {
    const body = await readJsonObject(req, 8192)
    const actor = { id: guard.admin.id, email: guard.admin.email }
    const scope = { actorId: guard.admin.id, manager: guard.admin.roleId == null || !!guard.admin.permissions?.includes('orders.manage') }
    if (body.action === 'request') {
      const result = await requestSecureInput({ req, orderId, actor, scope, lineId: body.lineId, requestKey: body.requestKey, label: body.label, kind: body.kind, minutes: body.minutes })
      return reply(result, result.replayed ? 200 : 201)
    }
    if (body.action === 'consume') return reply(await consumeSecureInput({ req, orderId, id: idOf(body.id), actor, scope }))
    if (body.action === 'cancel') return reply(await cancelSecureInput({ req, orderId, id: idOf(body.id), actor, scope }))
    return reply({ error: 'عملیات درخواست امن معتبر نیست' }, 400)
  } catch (error) { return failure(error) }
}

export async function GET_customer(req: NextRequest, context: Context) {
  const off = await moduleGuard('store'); if (off) return off
  const user = await requireUser(req); if (!user) return reply({ error: 'برای ادامه وارد حساب شوید' }, 401)
  const orderId = idOf((await context.params).id)
  if (!orderId) return reply({ error: 'شناسه سفارش معتبر نیست' }, 400)
  if (!(await rateLimitStrict(`store:secure-requests:customer-read:${user.id}`, 60, 60_000)).ok) return reply({ error: 'کمی بعد دوباره تلاش کنید' }, 429)
  try { return reply(await customerSecureRequestContext(orderId, user.id)) }
  catch (error) { return failure(error) }
}

export async function POST_readiness(req: NextRequest, context: Context) {
  const off = await moduleGuard('store'); if (off) return off
  if (!localOrigin(req)) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const user = await requireUser(req); if (!user) return reply({ error: 'برای ادامه وارد حساب شوید' }, 401)
  const orderId = idOf((await context.params).id)
  if (!orderId) return reply({ error: 'شناسه سفارش معتبر نیست' }, 400)
  if (!(await rateLimitStrict(`store:input-readiness:${user.id}`, 10, 60_000)).ok) return reply({ error: 'کمی بعد دوباره تلاش کنید' }, 429)
  try {
    const body = await readJsonObject(req, 1024)
    if ((body.action !== 'ready' && body.action !== 'withdraw') ||
      (body.expected !== null && (typeof body.expected !== 'string' || !/^[a-f0-9-]{36}$/.test(body.expected)))) {
      return reply({ error: 'درخواست اعلام آمادگی معتبر نیست' }, 400)
    }
    return reply({ readiness: await changeInputReadiness({
      orderId, userId: user.id, action: body.action, expected: body.expected,
      authorize: async tx => (await requireUser(req, tx))?.id === user.id,
    }) })
  } catch (error) { return failure(error) }
}

export async function POST_customer(req: NextRequest, context: Context) {
  const off = await moduleGuard('store'); if (off) return off
  if (!localOrigin(req)) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const user = await requireUser(req); if (!user) return reply({ error: 'برای ادامه وارد حساب شوید' }, 401)
  const orderId = idOf((await context.params).id)
  if (!orderId) return reply({ error: 'شناسه سفارش معتبر نیست' }, 400)
  if (!(await rateLimitStrict(`store:secure-requests:customer-write:${user.id}:${orderId}`, 8, 300_000)).ok) return reply({ error: 'تعداد پاسخ‌ها زیاد است؛ کمی بعد دوباره تلاش کنید' }, 429)
  try {
    const body = await readJsonObject(req, 8192)
    const id = idOf(body.id)
    if (!id) return reply({ error: 'شناسه درخواست معتبر نیست' }, 400)
    return reply(await answerSecureInput(orderId, user.id, id, body.value))
  } catch (error) { return failure(error) }
}
