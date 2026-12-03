import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { StoreError } from '@/modules/store/domain/store'
import { orderConsultations, consultationInbox, requestConsultation, decideConsultation } from '@/modules/store/server/consultations'

const reply = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })
async function handle(req: NextRequest, orderId: number | null) {
  const write = req.method === 'POST'
  if (write && (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host))) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const guard = await adminGuard(req, 'store', ['orders.manage','store.orders.handle'])
  if ('response' in guard) return guard.response
  try {
    if (orderId !== null && (!Number.isSafeInteger(orderId) || orderId < 1 || orderId > 2147483647)) throw new StoreError('سفارش پیدا نشد', 404)
    if (!(await rateLimitStrict(`store:consultation:${write ? 'write' : 'read'}:${guard.admin.id}`, write ? 20 : 120, 60000)).ok) return reply({ error: 'کمی بعد تلاش کنید' }, 429)
    if (!write) return reply(await db.$transaction(tx => orderId === null ? consultationInbox(tx, req) : orderConsultations(tx, req, orderId)))
    const input = await readJsonObject(req, 12288)
    const allowed = input.action === 'REQUEST' ? ['action','topic','consultantId','question','requestKey'] : input.action === 'ANSWER' ? ['action','id','version','answer'] : ['action','id','version']
    if (Object.keys(input).some(key => !allowed.includes(key))) throw new StoreError('فیلد اضافی در درخواست مجاز نیست')
    if (input.action === 'REQUEST') { if (orderId === null) throw new StoreError('دعوت از سفارش مربوط ثبت می‌شود'); return reply(await requestConsultation(req, orderId, input)) }
    return reply(await decideConsultation(req, orderId, input))
  } catch (error) {
    if (error instanceof StoreError || error instanceof JsonBodyError) return reply({ error: error.message, code: error instanceof StoreError ? error.code : undefined }, error.status)
    if (error && typeof error === 'object' && 'code' in error && ['P2002','P2034'].includes(String(error.code))) return reply({ error: 'مشاوره هم‌زمان تغییر کرد؛ اطلاعات را تازه کنید' }, 409)
    throw error
  }
}
export const recipientConsultations = (req: NextRequest) => handle(req, null)
export const staffOrderConsultations = async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => handle(req, Number((await params).id))
