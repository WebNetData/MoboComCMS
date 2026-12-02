import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { requireUser } from '@/modules/identity/server/access'
import { moduleGuard } from '@/extensions/server/modules'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { StoreError } from '@/modules/store/domain/store'
import { completeExpertOrder, customerOrderConversation, ensureOrderConversation, notifyOrderCustomerReply } from '@/modules/store/server/order-conversation'
import { ORDER_CONVERSATION_SCOPE, isMixedOrder } from '@/modules/store/server/order-conversation/scope'
import { sanitizeMessage, richTextToPlain } from '@/shared/content/sanitize'
import { parseTicketSubmission, removeTicketFiles, saveTicketFiles, TicketUploadError, type TicketFile } from '@/modules/support/server/ticket-attachments'
import { persistTicketReply } from '@/modules/support/server/ticket-reply'
import { containsExpertSecret } from '@/modules/support/domain/expert-order-ticket'

type Context = { params: Promise<{ id: string }> }
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })
const idOf = (raw: string) => { const id = Number(raw); if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) throw new StoreError('شناسهٔ سفارش معتبر نیست', 400); return id }
const sameOrigin = (req: NextRequest) => !!req.headers.get('origin') && originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host)
function failure(error: unknown) {
  if (error && typeof error === 'object' && 'code' in error && ['P2002', 'P2034'].includes(String(error.code))) return reply({ error: 'سفارش هم‌زمان تغییر کرد؛ گفت‌وگو را تازه کنید', code: 'ORDER_CHANGED' }, 409)
  if (error instanceof StoreError || error instanceof JsonBodyError || error instanceof TicketUploadError) return reply({ error: error.message }, error.status)
  if (error instanceof Error && /STORE_DELIVERY_KEY/.test(error.message)) return reply({ error: 'کلید رمزنگاری فروشگاه تنظیم نشده است' }, 503)
  throw error
}

export async function POST_complete(req: NextRequest, { params }: Context) {
  if (!sameOrigin(req)) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  const guard = await adminGuard(req, 'store', ['orders.manage', 'store.orders.handle'])
  if ('response' in guard) return guard.response
  try {
    if (!(await rateLimitStrict(`store:complete:${guard.admin.id}`, 30, 60000)).ok) return reply({ error: 'کمی بعد تلاش کنید' }, 429)
    return reply(await completeExpertOrder(req, guard.admin, idOf((await params).id), await readJsonObject(req, 64_000)))
  } catch (error) { return failure(error) }
}

export async function customerConversation(req: NextRequest, { params }: Context) {
  const disabled = await moduleGuard('store')
  if (disabled) return disabled
  const actor = await requireUser(req)
  if (!actor) return reply({ error: 'ابتدا وارد حساب شوید' }, 401)
  const write = req.method === 'POST'
  if (write && !sameOrigin(req)) return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  let saved: TicketFile[] = []
  try {
    if (!(await rateLimitStrict(`store:conversation:${actor.id}`, write ? 40 : 240, 60000)).ok) return reply({ error: 'کمی بعد تلاش کنید' }, 429)
    const id = idOf((await params).id)
    if (!write) return reply(await customerOrderConversation(id, actor.id))
    const submission = req.headers.get('content-type')?.startsWith('multipart/form-data') ? await parseTicketSubmission(req) : { body: await readJsonObject(req, 16_384), files: [] }
    const input = submission.body as Record<string, unknown> | null
    const message = sanitizeMessage((typeof input?.message === 'string' ? input.message.trim() : '') || (submission.files.length ? 'تصویر پیوست سفارش' : ''))
    const plain = richTextToPlain(message)
    if (!plain || message.length > 12_000) throw new StoreError('متن پیام را تا ۱۲ هزار نویسه بنویسید')
    if (containsExpertSecret(plain)) throw new StoreError('رمز و کد ورود را فقط در بخش درخواست امن کارشناس وارد کنید', 422)
    const result = await db.$transaction(async tx => {
      const order = await tx.order.findFirst({ where: { id, userId: actor.id, status: 'PAID', invoice: { is: { status: 'PAID' } }, ...ORDER_CONVERSATION_SCOPE, productDelivery: { is: { status: { notIn: ['CANCELLED', 'RETURNED'] } } } }, select: { assigneeId: true, updatedAt: true, lines: { select: { kind: true } }, productDelivery: { select: { status: true } } } })
      if (!order) throw new StoreError('سفارش در دسترس نیست', 404)
      if (isMixedOrder(order.lines) ? ['CANCELLED', 'RETURNED'].includes(order.productDelivery?.status || '') : !['PENDING', 'PROCESSING', 'DELIVERED'].includes(order.productDelivery?.status || '')) throw new StoreError('سفارش در دسترس نیست', 404)
      if (!(await tx.order.updateMany({ where: { id, userId: actor.id, status: 'PAID', assigneeId: order.assigneeId, updatedAt: order.updatedAt }, data: { updatedAt: new Date(Math.max(Date.now(), order.updatedAt.getTime() + 1)) } })).count) throw new StoreError('سفارش هم‌زمان تغییر کرد؛ دوباره تلاش کنید', 409)
      const ticket = await ensureOrderConversation(tx, id, actor.id, order.assigneeId)
      if ((ticket.messages[0]?.id ?? null) !== input?.version) throw new StoreError('پیام تازه‌ای رسیده است؛ گفت‌وگو را تازه کنید', 409)
      if (submission.files.length) { await saveTicketFiles(submission.files); saved = submission.files }
      const messageId = await persistTicketReply(tx, ticket, actor.id, { message, staffReply: false, internal: false, files: submission.files })
      if (!messageId) throw new StoreError('گفت‌وگو هم‌زمان تغییر کرد؛ دوباره تلاش کنید', 409)
      await notifyOrderCustomerReply(tx, id, order.assigneeId, messageId)
      return customerOrderConversation(id, actor.id, tx)
    })
    return reply(result)
  } catch (error) { if (saved.length) await removeTicketFiles(saved); return failure(error) }
}
