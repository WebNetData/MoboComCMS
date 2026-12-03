import type { Prisma } from '@prisma/client'
import type { NextRequest } from 'next/server'
import { randomUUID } from 'node:crypto'
import { db } from '@/platform/database/prisma'
import { auditAdminStrict } from '@/platform/audit/server'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { encryptDigitalDelivery, decryptDigitalDelivery } from '@/modules/catalog/server/digital-delivery'
import { ORDER_CONVERSATION_SCOPE, isMixedOrder } from '@/modules/store/server/order-conversation/scope'
import { customerOrderLineDeliveries } from '@/modules/store/server/line-delivery'
import { lockOrderWork, type OrderWorkScope } from '@/modules/store/server/order-work'
import { lockOrderDispatch } from '@/modules/store/server/packing'
import type { InputReadiness } from '@/modules/store/domain/input-readiness'
import { StoreError } from '@/modules/store/domain/store'
import { secureLineContext, assertSecureLine, expireInactiveLineRequests } from './secure-requests/lines'
import { parseSecureAnswer, parseSecureRequest, secureRequestView, MAX_SECURE_REQUESTS, type SecureRequestView } from '@/modules/store/domain/secure-request'

type Client = Prisma.TransactionClient
type Row = { lineId?: number | null; lineLabel?: string; id: number; orderId: number; requestedById: number; requestKey: string; label: string; kind: string; status: string; encryptedValue: string; expiresAt: Date; answeredAt: Date | null; consumedAt: Date | null; createdAt: Date }
const VIEW = { lineId: true, id: true, label: true, kind: true, status: true, expiresAt: true } as const
const fail = (message: string, status = 409, code?: string) => new StoreError(message, status, code)
const safeView = (row: Pick<Row, keyof typeof VIEW>): SecureRequestView => secureRequestView(row)
function mapTransactionConflict(error: unknown, message: string): never {
  if (error && typeof error === 'object' && ['P2002', 'P2034'].includes(String((error as { code?: unknown }).code))) throw fail(message, 409, 'CONFLICT')
  throw error
}

async function expireOrder(tx: Client, orderId: number, assigneeId: number | null, now: Date) {
  await expireInactiveLineRequests(tx, orderId)
  await tx.orderSecureRequest.updateMany({
    where: { orderId, OR: [{ status: { in: ['OPEN', 'ANSWERED'] }, expiresAt: { lte: now } }, ...(assigneeId === null ? [{ status: { in: ['OPEN', 'ANSWERED'] } }] : [{ requestedById: { not: assigneeId }, status: { in: ['OPEN', 'ANSWERED'] } }])] },
    data: { status: 'CANCELLED', encryptedValue: '' },
  }).catch(error => mapTransactionConflict(error, 'درخواست هم‌زمان تغییر کرد؛ صفحه را تازه کنید'))
}

async function ownedOrder(tx: Client, orderId: number, userId?: number) {
  const order = await tx.order.findFirst({
    where: { id: orderId, status: 'PAID', invoice: { is: { status: 'PAID' } }, ...ORDER_CONVERSATION_SCOPE, ...(userId === undefined ? {} : { userId }) },
    select: {
      id: true, userId: true, assigneeId: true, updatedAt: true,
      assignee: { select: { role: true, status: true, erasedAt: true } },
      lines: { select: { kind: true } }, productDelivery: { select: { status: true } },
    },
  }).catch(error => mapTransactionConflict(error, 'درخواست هم‌زمان تغییر کرد؛ صفحه را تازه کنید'))
  if (!order || order.userId === null || !order.productDelivery) throw fail('سفارش مجازی پرداخت‌شده پیدا نشد', 404, 'ORDER_NOT_FOUND')
  return order
}

/** Preserve the original window for all-virtual orders. Mixed orders remain
 * open while an eligible manual or staff-fallback code line is incomplete. */
async function requestWorkIsActive(tx: Client, order: Awaited<ReturnType<typeof ownedOrder>>) {
  if (!isMixedOrder(order.lines)) return ['PENDING', 'PROCESSING'].includes(order.productDelivery?.status || '')
  if (['CANCELLED', 'RETURNED'].includes(order.productDelivery?.status || '')) return false
  const lines = await customerOrderLineDeliveries(order.userId!, order.id, false, tx)
  return lines.some(line => (line.mode === 'MANUAL' || line.mode === 'CODES' && line.staffFallback)
    && ['PENDING', 'PROCESSING', 'PARTIAL'].includes(line.status))
}

async function readinessContext(tx: Client, orderId: number) {
  const [stored, event] = await Promise.all([
    tx.storeInputReadiness.findUnique({ where: { orderId } }),
    tx.orderEvent.findFirst({ where: { orderId, status: 'ASSIGNED' }, orderBy: { id: 'desc' }, select: { id: true } }),
  ])
  return { stored, assignmentEventId: event?.id ?? null }
}

function readinessView(context: Awaited<ReturnType<typeof readinessContext>>, expertId: number, now: Date): InputReadiness {
  const { stored, assignmentEventId } = context
  const active = stored?.expertId === expertId && stored.assignmentEventId === assignmentEventId
    && !stored.withdrawnAt && stored.expiresAt > now
  return { revision: stored?.revision ?? null, expiresAt: active ? stored.expiresAt.toISOString() : null }
}

const readinessNoticeKey = (revision: string) => `store:input-ready:${revision}`
const activeExpert = (order: Awaited<ReturnType<typeof ownedOrder>>) =>
  order.assignee?.role === 'ADMIN' && order.assignee.status === 'ACTIVE' && order.assignee.erasedAt === null

export async function changeInputReadiness(input: {
  orderId: number; userId: number; action: 'ready' | 'withdraw'; expected: string | null
  authorize: (tx: Client) => Promise<boolean>
}): Promise<InputReadiness> {
  const { orderId, userId, action, expected, authorize } = input
  await ownedOrder(db, orderId, userId)
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, orderId)
    if (!await authorize(tx)) throw fail('دسترسی به سفارش مجاز نیست', 403)
    const order = await ownedOrder(tx, orderId, userId)
    const expertId = order.assigneeId
    if (!expertId || !activeExpert(order) || !await requestWorkIsActive(tx, order)) throw fail('اعلام آمادگی بعد از پذیرش سفارش فعال می‌شود')
    const context = await readinessContext(tx, orderId)
    const now = new Date()
    const current = readinessView(context, expertId, now)
    if (action === 'ready' && current.expiresAt) return current
    if (expected !== current.revision) throw fail('وضعیت آمادگی تغییر کرده است. صفحه را تازه کنید.')
    if (action === 'withdraw') {
      if (!current.expiresAt || !current.revision) return current
      await tx.storeInputReadiness.update({ where: { orderId }, data: { withdrawnAt: now } })
      await tx.userNotification.updateMany({ where: { dedupeKey: readinessNoticeKey(current.revision) }, data: { expiresAt: now } })
      return { revision: current.revision, expiresAt: null }
    }
    // A withdrawn window cannot be repeatedly reopened to flood the expert's inbox.
    if (context.stored?.withdrawnAt && context.stored.expertId === expertId
      && context.stored.assignmentEventId === context.assignmentEventId && context.stored.expiresAt > now) {
      throw fail('برای اعلام دوباره تا پایان بازهٔ قبلی صبر کنید')
    }
    const revision = randomUUID()
    const expiresAt = new Date(now.getTime() + 5 * 60_000)
    const data = { expertId, assignmentEventId: context.assignmentEventId, revision, expiresAt, withdrawnAt: null }
    await tx.storeInputReadiness.upsert({ where: { orderId }, create: { orderId, ...data }, update: data })
    await createInboxEvent({
      userId: expertId, kind: 'STORE_INPUT_READY', dedupeKey: readinessNoticeKey(revision),
      titleEn: 'A buyer is available to respond', titleFa: 'خریدار آمادهٔ پاسخ است',
      bodyFa: 'برای دیدن وضعیت فعلی، گفت‌وگوی سفارش را باز کنید.',
      href: `/admin/store/orders/${orderId}`, channels: [], expiresAt,
    }, tx)
    return { revision, expiresAt: expiresAt.toISOString() }
  }).catch(error => mapTransactionConflict(error, 'وضعیت آمادگی هم‌زمان تغییر کرد؛ صفحه را تازه کنید'))
}

async function claimBuyerOrder(tx: Client, order: Awaited<ReturnType<typeof ownedOrder>>, request: Row, userId: number) {
  const deliveryStatus = order.productDelivery?.status
  if (!await requestWorkIsActive(tx, order)) throw fail('رسیدگی این سفارش پایان یافته است', 409, 'ORDER_CLOSED')
  if (!order.assigneeId || request.requestedById !== order.assigneeId) throw fail('این درخواست دیگر فعال نیست', 409, 'REQUEST_STALE')
  const changed = await tx.order.updateMany({
    where: { id: order.id, userId, status: 'PAID', assigneeId: order.assigneeId, updatedAt: order.updatedAt, productDelivery: { is: { status: deliveryStatus! } } },
    data: { updatedAt: new Date(Math.max(Date.now(), order.updatedAt.getTime() + 1)) },
  }).catch(error => mapTransactionConflict(error, 'درخواست هم‌زمان تغییر کرد؛ صفحه را تازه کنید'))
  if (!changed.count) throw fail('وضعیت سفارش تغییر کرد؛ دوباره بارگیری کنید', 409, 'ORDER_CHANGED')
}

async function rows(tx: Client, orderId: number): Promise<Row[]> {
  const [requests, context] = await Promise.all([tx.orderSecureRequest.findMany({ where: { orderId }, orderBy: { id: 'asc' } }), secureLineContext(tx, orderId)])
  return requests.map(row => ({ ...row, ...(row.lineId ? { lineLabel: context.labels.get(row.lineId) || '' } : {}) })) as Row[]
}

export async function adminSecureRequestContext(orderId: number, actorId: number, scope: OrderWorkScope) {
  return db.$transaction(async tx => {
    await lockOrderWork(tx, orderId, scope)
    const order = await ownedOrder(tx, orderId)
    if (order.assigneeId !== actorId || !await requestWorkIsActive(tx, order)) throw fail('ابتدا رسیدگی را بپذیرید؛ فقط کارشناس مسئول می‌تواند درخواست ثبت کند', 403, 'NOT_YOUR_WORK')
    await expireOrder(tx, orderId, order.assigneeId, new Date())
    const context = await secureLineContext(tx, orderId)
    const readiness = readinessView(await readinessContext(tx, orderId), actorId, new Date())
    return { requests: (await rows(tx, orderId)).map(safeView), accountLines: context.accountLines, requiresLineSelection: context.requiresLineSelection, readiness }
  }).catch(error => mapTransactionConflict(error, 'درخواست هم‌زمان تغییر کرد؛ صفحه را تازه کنید'))
}

export async function adminSecureRequests(orderId: number, actorId: number, scope: OrderWorkScope): Promise<SecureRequestView[]> {
  return (await adminSecureRequestContext(orderId, actorId, scope)).requests
}

export async function customerSecureRequestContext(orderId: number, userId: number) {
  return db.$transaction(async tx => {
    const order = await ownedOrder(tx, orderId, userId)
    await expireOrder(tx, orderId, order.assigneeId, new Date())
    const readiness = order.assigneeId && activeExpert(order) && await requestWorkIsActive(tx, order)
      ? readinessView(await readinessContext(tx, orderId), order.assigneeId, new Date())
      : null
    return { requests: (await rows(tx, orderId)).map(safeView), readiness }
  }).catch(error => mapTransactionConflict(error, 'درخواست هم‌زمان تغییر کرد؛ صفحه را تازه کنید'))
}

export async function customerSecureRequests(orderId: number, userId: number): Promise<SecureRequestView[]> {
  return (await customerSecureRequestContext(orderId, userId)).requests
}

export async function requestSecureInput(input: {
  req: NextRequest; orderId: number; actor: { id: number; email: string }; scope: OrderWorkScope
  requestKey: unknown; label: unknown; kind: unknown; minutes?: unknown; lineId?: unknown
}) {
  const parsed = parseSecureRequest({ requestKey: input.requestKey, label: input.label, kind: input.kind, minutes: input.minutes })
  return db.$transaction(async tx => {
    await lockOrderWork(tx, input.orderId, input.scope)
    const order = await ownedOrder(tx, input.orderId)
    if (order.assigneeId !== input.actor.id || !await requestWorkIsActive(tx, order)) throw fail('فقط کارشناس مسئول در زمان رسیدگی می‌تواند درخواست کند', 403, 'NOT_YOUR_WORK')
    await expireOrder(tx, input.orderId, order.assigneeId, new Date())
    const lineId = await assertSecureLine(tx, input.orderId, input.lineId, true)
    const prior = await tx.orderSecureRequest.findUnique({ where: { requestKey: parsed.requestKey } }) as Row | null
    if (prior) {
      const priorMinutes = Math.round((prior.expiresAt.getTime() - prior.createdAt.getTime()) / 60_000)
      if ((prior.lineId ?? null) !== lineId || prior.orderId !== input.orderId || prior.requestedById !== input.actor.id || prior.label !== parsed.label || prior.kind !== parsed.kind || priorMinutes !== parsed.minutes) throw fail('شناسهٔ درخواست قبلاً برای مورد دیگری استفاده شده است', 409, 'REQUEST_KEY_CONFLICT')
      if (prior.status === 'OPEN' && prior.expiresAt > new Date()) {
        const requests = (await rows(tx, input.orderId)).map(safeView)
        return { request: requests.find(row => row.id === prior.id)!, requests, replayed: true }
      }
      throw fail('این درخواست قبلاً استفاده یا منقضی شده است', 409, 'REQUEST_KEY_USED')
    }
    const pending = await tx.orderSecureRequest.count({ where: { orderId: input.orderId, requestedById: input.actor.id, status: { in: ['OPEN', 'ANSWERED'] }, expiresAt: { gt: new Date() } } })
    if (pending >= MAX_SECURE_REQUESTS) throw fail(`حداکثر ${MAX_SECURE_REQUESTS.toLocaleString('fa-IR')} درخواست هم‌زمان مجاز است`, 409, 'REQUEST_LIMIT')
    const created = await tx.orderSecureRequest.create({ data: {
      lineId, orderId: input.orderId, requestedById: input.actor.id, requestKey: parsed.requestKey,
      label: parsed.label, kind: parsed.kind, status: 'OPEN', encryptedValue: '', expiresAt: parsed.expiresAt,
    } }) as Row
    await tx.orderEvent.create({ data: { orderId: input.orderId, status: 'CUSTOMER_ACTION_REQUIRED', note: 'برای ادامهٔ رسیدگی، پاسخ امن مشتری لازم است', visible: false, actorId: input.actor.id } })
    if (order.userId === null) throw fail('حساب مشتری سفارش در دسترس نیست', 409)
    await createInboxEvent({
      userId: order.userId, kind: 'STORE_ACTION_REQUIRED', dedupeKey: `store-secure:${created.id}:request`,
      titleEn: 'The specialist needs information for your order', titleFa: 'کارشناس برای ادامهٔ سفارش به پاسخ شما نیاز دارد',
      bodyEn: 'Open your order to provide the requested information securely.', bodyFa: 'برای ثبت امن پاسخ، جزئیات سفارش را باز کنید.',
      href: `/dashboard/orders/${input.orderId}`, expiresAt: created.expiresAt,
    }, tx)
    await auditAdminStrict({ req: input.req, actor: input.actor, action: 'store.order.secure_request.open', targetType: 'order_secure_request', targetId: created.id, metadata: { orderId: input.orderId, kind: created.kind, expiresAt: created.expiresAt.toISOString() } }, tx)
    const requests = (await rows(tx, input.orderId)).map(safeView)
    return { request: requests.find(row => row.id === created.id)!, requests, replayed: false }
  }).catch(error => mapTransactionConflict(error, 'درخواست هم‌زمان تغییر کرد؛ صفحه را تازه کنید'))
}

export async function answerSecureInput(orderId: number, userId: number, id: number, rawValue: unknown) {
  const value = parseSecureAnswer(rawValue)
  return db.$transaction(async tx => {
    const order = await ownedOrder(tx, orderId, userId)
    await expireOrder(tx, orderId, order.assigneeId, new Date())
    const request = await tx.orderSecureRequest.findFirst({ where: { id, orderId, status: 'OPEN', expiresAt: { gt: new Date() } } }) as Row | null
    if (!request) throw fail('درخواست فعال پیدا نشد؛ از کارشناس بخواهید درخواست تازه‌ای بفرستد', 404, 'REQUEST_NOT_FOUND')
    await claimBuyerOrder(tx, order, request, userId)
    if (request.lineId) await assertSecureLine(tx, orderId, request.lineId)
    const now = new Date()
    const changed = await tx.orderSecureRequest.updateMany({ where: { id, orderId, requestedById: order.assigneeId!, status: 'OPEN', expiresAt: { gt: now } }, data: { status: 'ANSWERED', encryptedValue: encryptDigitalDelivery(value), answeredAt: now } })
    if (!changed.count) throw fail('درخواست هم‌زمان تغییر کرد یا منقضی شد', 409, 'REQUEST_CHANGED')
    await tx.orderEvent.create({ data: { orderId, status: 'CUSTOMER_SECURE_REPLY', note: 'مشتری به درخواست امن کارشناس پاسخ داد', visible: false, actorId: userId } })
    await createInboxEvent({
      userId: request.requestedById, kind: 'STORE_CUSTOMER_REPLY', dedupeKey: `store-secure:${id}:answer`,
      titleEn: 'The customer responded to your secure request', titleFa: 'مشتری به درخواست امن شما پاسخ داد',
      bodyEn: 'Open the assigned order to use the response.', bodyFa: 'برای دریافت پاسخ امن، سفارش واگذارشده را باز کنید.',
      href: `/admin/store/orders/${orderId}`,
    }, tx)
    return { requests: (await rows(tx, orderId)).map(safeView) }
  }, { isolationLevel: 'Serializable' }).catch(error => mapTransactionConflict(error, 'پاسخ هم‌زمان ثبت شد؛ صفحه را تازه کنید'))
}

export async function consumeSecureInput(input: { req: NextRequest; orderId: number; id: number; actor: { id: number; email: string }; scope: OrderWorkScope }) {
  return db.$transaction(async tx => {
    await lockOrderWork(tx, input.orderId, input.scope)
    const order = await ownedOrder(tx, input.orderId)
    if (order.assigneeId !== input.actor.id || !await requestWorkIsActive(tx, order)) throw fail('فقط کارشناس مسئول هنگام رسیدگی می‌تواند پاسخ را دریافت کند', 403, 'NOT_YOUR_WORK')
    await expireOrder(tx, input.orderId, order.assigneeId, new Date())
    const request = await tx.orderSecureRequest.findFirst({ where: { id: input.id, orderId: input.orderId, requestedById: input.actor.id, status: 'ANSWERED', expiresAt: { gt: new Date() } } }) as Row | null
    if (!request || !request.encryptedValue) throw fail('پاسخ معتبر یا قابل‌استفاده‌ای وجود ندارد', 409, 'ANSWER_NOT_READY')
    if (request.lineId) await assertSecureLine(tx, input.orderId, request.lineId)
    const value = decryptDigitalDelivery(request.encryptedValue)
    const now = new Date()
    const claimed = await tx.orderSecureRequest.updateMany({ where: { id: request.id, orderId: input.orderId, requestedById: input.actor.id, status: 'ANSWERED', expiresAt: { gt: now }, encryptedValue: request.encryptedValue }, data: { status: 'CONSUMED', encryptedValue: '', consumedAt: now } })
    if (!claimed.count) throw fail('پاسخ هم‌زمان دریافت یا منقضی شد', 409, 'ANSWER_CONSUMED')
    await tx.orderEvent.create({ data: { orderId: input.orderId, status: 'SECURE_REPLY_CONSUMED', note: 'کارشناس پاسخ امن مشتری را دریافت کرد', visible: false, actorId: input.actor.id } })
    await auditAdminStrict({ req: input.req, actor: input.actor, action: 'store.order.secure_request.consume', targetType: 'order_secure_request', targetId: request.id, metadata: { orderId: input.orderId, kind: request.kind } }, tx)
    return { value, requests: (await rows(tx, input.orderId)).map(safeView) }
  }).catch(error => mapTransactionConflict(error, 'پاسخ هم‌زمان دریافت شد؛ صفحه را تازه کنید'))
}

export async function cancelSecureInput(input: { req: NextRequest; orderId: number; id: number; actor: { id: number; email: string }; scope: OrderWorkScope }) {
  return db.$transaction(async tx => {
    await lockOrderWork(tx, input.orderId, input.scope)
    const order = await ownedOrder(tx, input.orderId)
    if (order.assigneeId !== input.actor.id || !await requestWorkIsActive(tx, order)) throw fail('فقط کارشناس مسئول هنگام رسیدگی می‌تواند درخواست را لغو کند', 403, 'NOT_YOUR_WORK')
    const changed = await tx.orderSecureRequest.updateMany({ where: { id: input.id, orderId: input.orderId, requestedById: input.actor.id, status: { in: ['OPEN', 'ANSWERED'] } }, data: { status: 'CANCELLED', encryptedValue: '' } })
    if (!changed.count) throw fail('درخواست فعال پیدا نشد', 404, 'REQUEST_NOT_FOUND')
    await tx.orderEvent.create({ data: { orderId: input.orderId, status: 'SECURE_REQUEST_CANCELLED', note: 'درخواست امن مشتری لغو شد', visible: false, actorId: input.actor.id } })
    await auditAdminStrict({ req: input.req, actor: input.actor, action: 'store.order.secure_request.cancel', targetType: 'order_secure_request', targetId: input.id, metadata: { orderId: input.orderId } }, tx)
    return { requests: (await rows(tx, input.orderId)).map(safeView) }
  })
}

/** Completing one account erases its unconsumed responses in the same transaction. */
export async function cancelLineSecureInputs(tx: Client, orderId: number, lineId: number) {
  return tx.orderSecureRequest.updateMany({ where: { orderId, lineId, status: { in: ['OPEN', 'ANSWERED'] } }, data: { status: 'CANCELLED', encryptedValue: '' } })
}

/** Scheduler hook: expired answers are erased from the database, not just hidden from readers. */
export async function cleanupExpiredOrderSecureRequests(client: Pick<Client, 'orderSecureRequest'> = db) {
  const now = new Date()
  return client.orderSecureRequest.updateMany({ where: { status: { in: ['OPEN', 'ANSWERED'] }, expiresAt: { lte: now } }, data: { status: 'CANCELLED', encryptedValue: '' } })
}
