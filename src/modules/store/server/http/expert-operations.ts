import type { NextRequest } from 'next/server'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { requireUser } from '@/modules/identity/server/access'
import { moduleGuard } from '@/extensions/server/modules'
import { StoreError } from '@/modules/store/domain/store'
import { SecureRequestInputError } from '@/modules/store/domain/secure-request'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { auditAdminStrict } from '@/platform/audit/server'
import { db } from '@/platform/database/prisma'
import { RevisionError } from '@/modules/content/server/revisions'
import { getExpertOperationsPolicy, getExpertOperationsPolicyRevision, saveExpertOperationsPolicy } from '@/modules/store/server/expert-operations/policy'
import { autoAssignExpertOrder, saveExpertProfile } from '@/modules/store/server/expert-operations/routing'
import { adminExpertWork, expertRoster, expertWorkView } from '@/modules/store/server/expert-operations/read'
import { advanceExpertWork, holdExpertWork, initializeExpertWork, resumeExpertWork } from '@/modules/store/server/expert-operations/work'
import { customerQueueSummary } from '@/modules/store/server/expert-operations'
import { buyerStoreAccess } from '@/modules/store/server/http/line-delivery'
import { customerExpertWork } from '@/modules/store/server/expert-operations/read'

type Context = { params: Promise<{ id: string }> }
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })
const idOf = (raw: unknown) => { const id = Number(raw); return Number.isSafeInteger(id) && id > 0 && id <= 2_147_483_647 ? id : 0 }
const manager = (admin: { roleId?: number | null; permissions?: string[] | null }) => admin.roleId == null || !!admin.permissions?.includes('orders.manage')
const localOrigin = (req: NextRequest) => !!req.headers.get('origin') && originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host)

function failure(error: unknown) {
  if (error instanceof StoreError || error instanceof SecureRequestInputError || error instanceof JsonBodyError) return reply({ error: error.message, code: 'code' in error ? error.code : undefined }, error.status)
  if (error instanceof RevisionError) return reply({ error: error.message, code: 'SETTINGS_CONFLICT' }, error.status)
  if (error && typeof error === 'object' && ['P2002', 'P2034'].includes(String((error as { code?: unknown }).code))) return reply({ error: 'درخواست هم‌زمان تغییر کرد؛ صفحه را تازه کنید', code: 'CONFLICT' }, 409)
  throw error
}

async function admin(req: NextRequest, action: 'read' | 'write') {
  const off = await moduleGuard('store')
  if (off) return { response: off } as const
  if (action === 'write' && !localOrigin(req)) return { response: reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403) } as const
  const guard = await adminGuard(req, 'store', ['orders.manage', 'store.orders.handle'])
  if ('response' in guard) return { response: guard.response } as const
  const writeRate = action === 'write'
  if (!(await rateLimitStrict(`store:expert-operations:${writeRate ? 'write' : 'read'}:${guard.admin.id}`, writeRate ? 30 : 60, 60_000)).ok) return { response: reply({ error: 'تعداد درخواست‌ها زیاد است؛ کمی بعد تلاش کنید' }, 429) } as const
  return { admin: guard.admin, manager: manager(guard.admin) } as const
}

export async function GET_expert_operations(req: NextRequest) {
  const access = await admin(req, 'read')
  if ('response' in access) return access.response
  try {
    const [policy, revision, roster, products] = await Promise.all([
      getExpertOperationsPolicy(), getExpertOperationsPolicyRevision(), expertRoster(access.admin.id, access.manager),
      access.manager ? db.product.findMany({ where: { kind: 'VIRTUAL', active: true }, select: { id: true, name: true, digitalMode: true, currency: true, sellerId: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }) : Promise.resolve([]),
    ])
    return reply({ policy, revision, experts: roster.experts, products, manager: access.manager })
  } catch (error) { return failure(error) }
}

export async function POST_expert_operations(req: NextRequest) {
  const access = await admin(req, 'write')
  if ('response' in access) return access.response
  try {
    const body = await readJsonObject(req, 24_000)
    const scope = { actorId: access.admin.id, manager: access.manager }
    const actor = { id: access.admin.id, email: access.admin.email }
    if (body.action === 'profile') {
      const profile = await saveExpertProfile({ req, actor, manager: access.manager, userId: body.userId ?? access.admin.id, presence: body.presence, availableUntil: body.availableUntil, capacity: body.capacity, skills: body.skills, productIds: body.productIds, revision: body.revision })
      return reply({ profile })
    }
    if (body.action === 'policy') {
      if (!access.manager) return reply({ error: 'تنظیم سیاست فقط با مدیر سفارش‌ها است' }, 403)
      const policy = await saveExpertOperationsPolicy(body.policy, { req, actor, expected: typeof body.revision === 'string' ? body.revision : null })
      return reply({ policy, revision: await getExpertOperationsPolicyRevision() })
    }
    if (body.action === 'auto-assign') {
      if (!access.manager) return reply({ error: 'تخصیص خودکار فقط با مدیر سفارش‌ها است' }, 403)
      const orderId = idOf(body.orderId)
      if (!orderId) return reply({ error: 'شناسهٔ سفارش معتبر نیست' }, 400)
      const result = await autoAssignExpertOrder({ orderId, scope })
      await auditAdminStrict({ req, actor, action: 'store.expert_order.auto_assign', targetType: 'order', targetId: result.orderId, metadata: { assigneeId: result.assigneeId } })
      return reply(result, 201)
    }
    return reply({ error: 'عملیات معتبر نیست' }, 400)
  } catch (error) { return failure(error) }
}

export async function GET_order_operations(req: NextRequest, context: Context) {
  const access = await admin(req, 'read')
  if ('response' in access) return access.response
  const orderId = idOf((await context.params).id)
  if (!orderId) return reply({ error: 'شناسهٔ سفارش معتبر نیست' }, 400)
  try { return reply(await adminExpertWork(orderId, access.admin.id, { actorId: access.admin.id, manager: access.manager })) }
  catch (error) { return failure(error) }
}

export async function POST_order_operations(req: NextRequest, context: Context) {
  const access = await admin(req, 'write')
  if ('response' in access) return access.response
  const orderId = idOf((await context.params).id)
  if (!orderId) return reply({ error: 'شناسهٔ سفارش معتبر نیست' }, 400)
  try {
    const body = await readJsonObject(req, 16_000)
    const scope = { actorId: access.admin.id, manager: access.manager }
    const common = { orderId, actorId: access.admin.id, scope, req, email: access.admin.email }
    let result: { assigneeId?: number; work?: unknown; version?: number; status?: string }
    if (body.action === 'initialize') result = await initializeExpertWork(common)
    else if (body.action === 'advance') result = await advanceExpertWork({ ...common, version: body.version, targetExpertId: body.targetExpertId, summary: body.summary })
    else if (body.action === 'hold') result = await holdExpertWork({ ...common, version: body.version, reason: body.reason, holdUntil: body.holdUntil })
    else if (body.action === 'resume') result = await resumeExpertWork({ ...common, version: body.version })
    else return reply({ error: 'عملیات معتبر نیست' }, 400)
    const [work, order] = await Promise.all([
      db.storeExpertWork.findUnique({ where: { orderId } }),
      db.order.findUnique({ where: { id: orderId }, select: { assigneeId: true } }),
    ])
    return reply({ assigneeId: result.assigneeId ?? order?.assigneeId ?? null, work: work ? expertWorkView(work) : null })
  } catch (error) { return failure(error) }
}

export async function GET_buyer_order_operations(req: NextRequest, context: Context) {
  const off = await moduleGuard('store')
  if (off) return off
  const user = await requireUser(req)
  if (!user) return reply({ error: 'برای ادامه وارد حساب شوید' }, 401)
  const orderId = idOf((await context.params).id)
  if (!orderId) return reply({ error: 'شناسهٔ سفارش معتبر نیست' }, 400)
  if (!(await rateLimitStrict(`store:expert-operations:buyer-read:${user.id}`, 60, 60_000)).ok) return reply({ error: 'کمی بعد دوباره تلاش کنید' }, 429)
  try {
    if (req.nextUrl.searchParams.get('view') === 'queue') {
      const denied = await buyerStoreAccess(user.id); if (denied) return denied
      return reply(await customerQueueSummary(orderId, user.id))
    }
    return reply(await customerExpertWork(orderId, user.id))
  }
  catch (error) { return failure(error) }
}
