import type { NextRequest } from 'next/server'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { requireUser } from '@/modules/identity/server/access'
import { ReviewError } from '@/modules/reviews/domain/reviews'
import { StoreError } from '@/modules/store/domain/store'
import { managerFulfillmentQuality, rateFulfillmentQuality } from '@/modules/store/server/fulfillment-quality'
import { buyerStoreAccess } from '@/modules/store/server/http/line-delivery'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })
}

function resourceId(raw: string) {
  const id = Number(raw)
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw new StoreError('ردیف سفارش پیدا نشد', 404)
  return id
}

function failure(error: unknown) {
  if (error instanceof StoreError || error instanceof ReviewError || error instanceof JsonBodyError) return reply({ error: error.message }, error.status)
  throw error
}

export async function GET_admin(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await adminGuard(req, 'store', ['orders.manage'])
  if ('response' in guard) return guard.response
  try {
    const orderId = resourceId((await params).id)
    return reply({ lines: await managerFulfillmentQuality(orderId) })
  } catch (error) {
    return failure(error)
  }
}

export async function POST_buyer(req: NextRequest, { params }: { params: Promise<{ id: string; lineId: string }> }) {
  const origin = req.headers.get('origin')
  if (!origin || !originIsThisSite(origin, req.headers.get('host') || req.nextUrl.host)) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const actor = await requireUser(req)
  if (!actor) return reply({ error: 'ابتدا وارد حساب شوید' }, 401)
  const denied = await buyerStoreAccess(actor.id)
  if (denied) return denied
  if (!(await rateLimitStrict(`store:fulfillment-quality:${actor.id}`, 30, 60000)).ok) return reply({ error: 'کمی بعد دوباره تلاش کنید' }, 429)

  try {
    const { id, lineId } = await params
    const input = await readJsonObject(req, 256)
    if (Object.keys(input).some(key => key !== 'rating')) return reply({ error: 'فقط امتیاز ارزیابی را وارد کنید' }, 400)
    return reply({ evaluation: await rateFulfillmentQuality(actor.id, resourceId(id), resourceId(lineId), input.rating) })
  } catch (error) {
    return failure(error)
  }
}
