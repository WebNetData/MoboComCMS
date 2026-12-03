import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { requireUser } from '@/modules/identity/server/access'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { buyerStoreAccess } from '@/modules/store/server/http/line-delivery'
import { StoreError } from '@/modules/store/domain/store'
import { paidEscalationOrder, escalationView, requestOrderEscalation, decideOrderEscalation } from '@/modules/store/server/escalations'
type Context = { params: Promise<{ id: string }> }
const reply = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })
async function handle(req: NextRequest, { params }: Context, manager: boolean) {
  const write = req.method === 'POST'
  if (write && (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host))) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const guard = manager ? await adminGuard(req, 'store', ['orders.manage']) : null
  if (guard && 'response' in guard) return guard.response
  const actor = guard && 'admin' in guard ? guard.admin : await requireUser(req)
  if (!actor) return reply({ error: 'ابتدا وارد حساب شوید' }, 401)
  if (!manager) { const denied = await buyerStoreAccess(actor.id); if (denied) return denied }
  try {
    if (!(await rateLimitStrict(`store:escalation:${manager ? 'manager' : 'buyer'}:${write ? 'write' : 'read'}:${actor.id}`, write ? 20 : 120, 60000)).ok) return reply({ error: 'کمی بعد تلاش کنید' }, 429)
    const id = Number((await params).id); if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw new StoreError('سفارش پیدا نشد', 404)
    if (!write) { const access = manager ? { managerId: actor.id } : { userId: actor.id }; return reply(await escalationView(db, await paidEscalationOrder(db, id, access), access)) }
    const input = await readJsonObject(req, 2048)
    const allowed = input.action === 'REQUEST' ? ['action','kind','reason','requestKey'] : input.action === 'REASSIGN' ? ['action','id','version','targetExpertId','expectedAssigneeId','expectedWorkVersion'] : input.action === 'RESOLVE' || input.action === 'REJECT' ? ['action','id','version','resolution'] : ['action','id','version']
    if (Object.keys(input).some(key => !allowed.includes(key))) throw new StoreError('فیلد اضافی در درخواست مجاز نیست')
    if (input.action === 'REQUEST') { if (manager) throw new StoreError('درخواست بررسی با مشتری است', 403); return reply(await requestOrderEscalation(req, actor.id, id, input)) }
    return reply(await decideOrderEscalation(req, id, actor.id, manager, input))
  } catch (error) {
    if (error instanceof StoreError || error instanceof JsonBodyError) return reply({ error: error.message, code: error instanceof StoreError ? error.code : undefined }, error.status)
    if (error && typeof error === 'object' && 'code' in error && ['P2002','P2034'].includes(String(error.code))) return reply({ error: 'درخواست هم‌زمان تغییر کرد؛ اطلاعات را تازه کنید' }, 409)
    throw error
  }
}
export const buyerEscalations = (req: NextRequest, context: Context) => handle(req, context, false)
export const managerEscalations = (req: NextRequest, context: Context) => handle(req, context, true)
