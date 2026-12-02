import type { NextRequest } from 'next/server'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { StoreError } from '@/modules/store/domain/store'
import { previewExpertBulk, sendExpertBulk } from '@/modules/store/server/expert-bulk'

export async function POST_expertBulk(req: NextRequest) {
  const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })
  if (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host)) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const guard = await adminGuard(req, 'store', ['orders.manage', 'store.orders.handle']); if ('response' in guard) return guard.response
  try {
    if (!(await rateLimitStrict(`store:expert-bulk:${guard.admin.id}`, 12, 60000)).ok) return reply({ error: 'کمی بعد تلاش کنید' }, 429)
    const input = await readJsonObject(req, 32_000)
    if (input.action === 'preview') return reply(await previewExpertBulk(guard.admin, input))
    if (input.action === 'send') return reply(await sendExpertBulk(req, guard.admin, input))
    throw new StoreError('عملیات معتبر نیست')
  } catch (error) {
    if (error instanceof StoreError || error instanceof JsonBodyError) return reply({ error: error.message }, error.status)
    if (error instanceof Error && /STORE_DELIVERY_KEY/.test(error.message)) return reply({ error: 'کلید رمزنگاری فروشگاه تنظیم نشده است' }, 503)
    throw error
  }
}
