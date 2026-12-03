import type { NextRequest } from 'next/server'
import { requireUser } from '@/modules/identity/server/access'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { buyerStoreAccess } from '@/modules/store/server/http/line-delivery'
import { MAX_SERVICE_DESTINATIONS } from '@/modules/store/domain/service-destinations'
import { StoreError } from '@/modules/store/domain/store'
import { deleteServiceDestination, saveServiceDestination, serviceDestinations } from '@/modules/store/server/service-destinations'

const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' } })
const positiveInt = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2147483647

async function handle(req: NextRequest, method: 'GET' | 'POST' | 'PATCH' | 'DELETE') {
  if (method !== 'GET' && (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host))) return reply({ error: 'درخواست باید از همین سایت ارسال شود', code: 'ORIGIN_REQUIRED' }, 403)
  const user = await requireUser(req)
  if (!user) return reply({ error: 'ابتدا وارد حساب شوید', code: 'LOGIN_REQUIRED' }, 401)
  const denied = await buyerStoreAccess(user.id); if (denied) return denied
  if (!(await rateLimitStrict(`store:destinations:${user.id}:${method === 'GET' ? 'read' : 'write'}`, method === 'GET' ? 60 : 30, 60000)).ok) return reply({ error: 'کمی بعد دوباره تلاش کنید', code: 'RATE_LIMITED' }, 429)
  try {
    if (method === 'GET') return reply({ destinations: await serviceDestinations(user.id), limit: MAX_SERVICE_DESTINATIONS })
    const body = await readJsonObject(req, 4096)
    const allowed = method === 'POST' ? ['destination'] : method === 'PATCH' ? ['id', 'version', 'destination'] : ['id', 'version']
    if (Object.keys(body).some(key => !allowed.includes(key))) throw new StoreError('فیلد اضافی در درخواست مجاز نیست')
    const existing = method === 'POST' ? undefined : positiveInt(body.id) && positiveInt(body.version) ? { id: body.id as number, version: body.version as number } : null
    if (existing === null) throw new StoreError('شناسه یا نسخهٔ مقصد معتبر نیست')
    if (method === 'DELETE') { await deleteServiceDestination(user.id, existing!); return reply({ deleted: true }) }
    return reply({ destination: await saveServiceDestination(user.id, body.destination, existing) }, method === 'POST' ? 201 : 200)
  } catch (error) {
    if (error instanceof StoreError || error instanceof JsonBodyError) return reply({ error: error.message, code: error instanceof StoreError ? error.code : 'INVALID_JSON' }, error.status)
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2034') return reply({ error: 'درخواست هم‌زمان رسید؛ دوباره تلاش کنید', code: 'DESTINATION_CHANGED' }, 409)
    return reply({ error: 'ذخیره یا دریافت مقصد انجام نشد؛ دوباره تلاش کنید', code: 'DESTINATION_FAILED' }, 500)
  }
}

export const GET_destinations = (req: NextRequest) => handle(req, 'GET')
export const POST_destinations = (req: NextRequest) => handle(req, 'POST')
export const PATCH_destinations = (req: NextRequest) => handle(req, 'PATCH')
export const DELETE_destinations = (req: NextRequest) => handle(req, 'DELETE')
