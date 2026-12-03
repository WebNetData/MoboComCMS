import type { NextRequest } from 'next/server'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { StoreError } from '@/modules/store/domain/store'
import { TicketReplyError } from '@/modules/support/server/ticket-reply'
import { orderFollowupLinks, linkOrderFollowup } from '@/modules/store/server/followup-links'
const reply = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })
export async function followupLinks(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const write = req.method === 'POST'
  if (write && (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host))) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const guard = await adminGuard(req, 'store', ['orders.manage','store.orders.handle']); if ('response' in guard) return guard.response
  try {
    if (!(await rateLimitStrict(`store:followup:${write ? 'write' : 'read'}:${guard.admin.id}`, write ? 20 : 120, 60000)).ok) return reply({ error: 'کمی بعد تلاش کنید' }, 429)
    const id = Number((await params).id); if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw new StoreError('سفارش پیدا نشد', 404)
    if (!write) return reply(await orderFollowupLinks(req, id))
    const input = await readJsonObject(req, 2048)
    if (input.action !== 'LINK' || Object.keys(input).some(key => !['action','ticketId','updatedAt','requestKey'].includes(key))) throw new StoreError('درخواست اتصال معتبر نیست')
    return reply(await linkOrderFollowup(req, id, input))
  } catch (error) {
    if (error instanceof StoreError || error instanceof TicketReplyError || error instanceof JsonBodyError) return reply({ error: error.message, ...('code' in error ? { code: error.code } : {}) }, error.status)
    if (error && typeof error === 'object' && 'code' in error && ['P2002','P2034'].includes(String(error.code))) return reply({ error: 'پیگیری هم‌زمان تغییر کرد؛ اطلاعات را تازه کنید' }, 409)
    throw error
  }
}
