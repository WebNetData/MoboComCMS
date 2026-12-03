import { createHash } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { requirePerm, type AuthedUser } from '@/modules/identity/server/access'
import { auditAdminStrict } from '@/platform/audit/server'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { storeFollowupCandidates, claimStoreFollowup } from '@/modules/support/server/store-followups'
import { StoreError } from '@/modules/store/domain/store'
import { returnedLineQuantity } from '@/modules/store/domain/line-delivery'
import type { OrderFollowupLinksView } from '@/modules/store/domain/followup-links'
import { ensureOrderConversation } from '@/modules/store/server/order-conversation'
import { lockOrderDispatch } from '@/modules/store/server/packing'
import { isModuleEnabled } from '@/extensions/server/modules'
import type { StoreFollowupContext } from '@/modules/store/domain/followup-links'

async function orderContext(tx: Prisma.TransactionClient, orderId: number, actor: AuthedUser) {
  const manager = actor.roleId == null || !!actor.permissions?.includes('orders.manage')
  const order = await tx.order.findFirst({ where: { id: orderId, productId: { not: null }, status: 'PAID', ...(manager ? {} : { assigneeId: actor.id }), user: { is: { status: 'ACTIVE', erasedAt: null } }, invoice: { is: { status: 'PAID' } }, productDelivery: { is: { status: { notIn: ['CANCELLED','RETURNED'] } } } }, select: { id: true, userId: true, assigneeId: true, invoice: { select: { userId: true } }, lines: { select: { kind: true, deliveryMode: true, sellerId: true, sellerStatus: true, line: true, quantity: true } }, returns: { where: { status: 'REFUNDED' }, select: { lines: true } } } })
  if (!order?.userId || order.invoice?.userId !== order.userId || !order.lines.some(line => line.kind === 'VIRTUAL' && line.deliveryMode === 'MANUAL' && line.sellerId === null && line.sellerStatus !== 'CANCELLED' && returnedLineQuantity(line.line, line.quantity, order.returns) < line.quantity)) throw new StoreError('سفارش دارای گفت‌وگوی قابل پیگیری پیدا نشد', 404)
  return { ...order, userId: order.userId }
}
async function actorFor(req: NextRequest, tx: Prisma.TransactionClient) {
  const actor = await requirePerm(req, 'orders.manage', tx) || await requirePerm(req, 'store.orders.handle', tx)
  if (!actor) throw new StoreError('دسترسی مجاز نیست', 403)
  return actor
}
async function view(tx: Prisma.TransactionClient, req: NextRequest, order: Awaited<ReturnType<typeof orderContext>>): Promise<OrderFollowupLinksView> {
  const supportActor = await requirePerm(req, 'tickets.handle', tx)
  const primary = await tx.ticket.findUnique({ where: { expertRequestKey: `store:${order.id}` }, select: { id: true, userId: true, orderId: true, storePrimaryTicketId: true } })
  if (primary && (primary.userId !== order.userId || primary.orderId !== order.id || primary.storePrimaryTicketId !== null)) throw new StoreError('گفت‌وگوی اصلی با سفارش مطابقت ندارد', 409)
  const links = primary ? await tx.ticket.findMany({ where: { userId: order.userId, orderId: order.id, storePrimaryTicketId: primary.id }, select: { id: true, storeLinkedAt: true }, orderBy: { id: 'desc' }, take: 20 }) : []
  return { version: 1, asOf: new Date().toISOString(), canLink: !!supportActor && links.length < 20, primaryTicketId: primary?.id || null, candidates: supportActor && links.length < 20 ? await storeFollowupCandidates(tx, { orderId: order.id, userId: order.userId, actor: supportActor }) : [], links: links.map(row => ({ id: row.id, linkedAt: row.storeLinkedAt!.toISOString() })) }
}
export async function orderFollowupLinks(req: NextRequest, orderId: number) {
  return db.$transaction(async tx => view(tx, req, await orderContext(tx, orderId, await actorFor(req, tx))))
}
export async function linkOrderFollowup(req: NextRequest, orderId: number, input: Record<string, unknown>) {
  const sourceId = input.ticketId, stamp = typeof input.updatedAt === 'string' ? new Date(input.updatedAt) : new Date(NaN)
  if (typeof sourceId !== 'number' || !Number.isSafeInteger(sourceId) || Number(sourceId) < 1 || Number(sourceId) > 2147483647 || !Number.isFinite(stamp.getTime()) || typeof input.requestKey !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(input.requestKey)) throw new StoreError('پیگیری یا نسخهٔ آن معتبر نیست')
  const requestKey = input.requestKey, requestHash = createHash('sha256').update(JSON.stringify({ orderId, sourceId, stamp: stamp.toISOString() })).digest('hex')
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, orderId)
    const actor = await actorFor(req, tx), order = await orderContext(tx, orderId, actor), supportActor = await requirePerm(req, 'tickets.handle', tx)
    if (!supportActor || supportActor.id !== actor.id) throw new StoreError('اتصال پیگیری به دسترسی پشتیبانی هم نیاز دارد', 403)
    const replay = await tx.ticket.findUnique({ where: { storeLinkRequestKey: requestKey }, select: { id: true, orderId: true, userId: true, storeLinkRequestHash: true } })
    if (replay) { if (replay.id !== sourceId || replay.orderId !== order.id || replay.userId !== order.userId || replay.storeLinkRequestHash !== requestHash) throw new StoreError('شناسهٔ تکرار به درخواست دیگری مربوط است', 409); return view(tx, req, order) }
    const primary = await ensureOrderConversation(tx, order.id, order.userId, order.assigneeId)
    await claimStoreFollowup(tx, { actor: supportActor, orderId, userId: order.userId, primaryId: primary.id, sourceId: Number(sourceId), stamp, requestKey, requestHash })
    await createInboxEvent({ userId: order.userId, kind: 'ORDER_STATUS', dedupeKey: `store-followup-link:${sourceId}`, titleEn: 'Order follow-up linked', titleFa: 'پیگیری سفارش به گفت‌وگوی اصلی متصل شد', bodyFa: 'سوابق قبلی حفظ شده است؛ پیام‌های بعدی را در گفت‌وگوی اصلی همین سفارش ارسال کنید.', href: `/dashboard/orders/${order.id}` }, tx)
    await auditAdminStrict({ req, actor, action: 'store.followup.link', targetType: 'order', targetId: order.id, metadata: { ticketId: sourceId, primaryTicketId: primary.id } }, tx)
    return view(tx, req, order)
  })
}

/** Projects a destination only; never grants access to source messages/files. */
export async function linkedFollowupContext(req: NextRequest, source: { orderId: number | null; userId: number; storePrimaryTicketId: number | null }, viewer: AuthedUser, staffView: boolean): Promise<StoreFollowupContext | null> {
  if (!source.storePrimaryTicketId || !source.orderId || !await isModuleEnabled('store')) return null
  if (staffView) {
    const actor = await requirePerm(req, 'orders.manage') || await requirePerm(req, 'store.orders.handle')
    if (!actor || !await db.order.count({ where: { id: source.orderId, assigneeId: actor.id } })) return null
  } else if (source.userId !== viewer.id) return null
  const primary = await db.ticket.findFirst({ where: { id: source.storePrimaryTicketId, userId: source.userId, orderId: source.orderId, expertRequestKey: `store:${source.orderId}`, storePrimaryTicketId: null, order: { is: { userId: source.userId, status: 'PAID', invoice: { is: { status: 'PAID', userId: source.userId } }, user: { is: { status: 'ACTIVE', erasedAt: null } } } } }, select: { id: true } })
  if (!primary) return null
  return { orderId: source.orderId, ticketId: primary.id, href: `${staffView ? '/admin/store' : '/dashboard'}/orders/${source.orderId}${staffView ? '' : '#order-conversation'}` }
}
