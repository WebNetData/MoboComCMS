import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { requirePerm } from '@/modules/identity/server/access'
import { auditAdminStrict } from '@/platform/audit/server'
import { StoreError } from '@/modules/store/domain/store'
import { correctionReason, MAX_DELIVERY_VERSIONS } from '@/modules/store/domain/delivery-revisions'
import { composeDeliveryDetails, DeliveryDetailsError } from '@/modules/store/domain/delivery-details'
import { digitalFingerprint, encryptDigitalDelivery } from '@/modules/catalog/server/digital-delivery'
import { lineDeliveryMode, returnedLineQuantity } from '@/modules/store/domain/line-delivery'
import { lockOrderDispatch } from '@/modules/store/server/packing'
import { lockOrderWork } from '@/modules/store/server/order-work'
import { ensureOrderConversation } from '@/modules/store/server/order-conversation/ticket'
import { persistTicketReply } from '@/modules/support/server/ticket-reply'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { customerOrderLineDeliveries } from './read'
import { deliveryVersion } from './version'

export async function correctOrderLine(req: NextRequest, actor: { id: number; email: string }, orderId: number, lineId: number, input: Record<string, unknown>) {
  if (typeof input.requestKey !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(input.requestKey) || !Number.isSafeInteger(input.version) || Number(input.version) < 1 || Number(input.version) >= MAX_DELIVERY_VERSIONS || !correctionReason(input.reason) || typeof input.keepPreviousFiles !== 'boolean') throw new StoreError('نسخه، دلیل یا شناسهٔ اصلاحیه معتبر نیست')
  const { requestKey, reason, keepPreviousFiles } = input
  const version = Number(input.version), targetVersion = version + 1
  let secret = ''
  const details = input.details && typeof input.details === 'object' && !Array.isArray(input.details) ? input.details as { items?: unknown; note?: unknown } : {}
  try { if (Array.isArray(details.items) && details.items.length || typeof details.note === 'string' && details.note.trim()) secret = composeDeliveryDetails(details) }
  catch (error) { if (error instanceof DeliveryDetailsError) throw new StoreError(error.message); throw error }
  return db.$transaction(async tx => {
    const manager = await requirePerm(req, 'orders.manage', tx), worker = manager || await requirePerm(req, 'store.orders.handle', tx)
    if (!worker || worker.id !== actor.id) throw new StoreError('دسترسی فعلی کافی نیست', 403)
    await lockOrderDispatch(tx, orderId)
    await lockOrderWork(tx, orderId, { actorId: actor.id, manager: !!manager })
    const line = await tx.orderLine.findFirst({ where: { id: lineId, orderId, kind: 'VIRTUAL' }, include: { delivery: { include: { revisions: { orderBy: { version: 'desc' }, take: 49 } } }, product: { select: { digitalMode: true, codesWhenEmpty: true } }, order: { include: { lines: { select: { id: true } }, user: { select: { status: true, erasedAt: true } }, invoice: true, productDelivery: true, returns: { where: { status: 'REFUNDED' }, select: { lines: true } } } } } })
    if (!line?.delivery || !line.order.userId || line.order.user?.status !== 'ACTIVE' || line.order.user.erasedAt || line.order.status !== 'PAID' || line.order.invoice?.status !== 'PAID' || line.delivery.erasedAt || ['CANCELLED', 'RETURNED'].includes(line.order.productDelivery?.status || '') || line.sellerStatus === 'CANCELLED' || returnedLineQuantity(line.line, line.quantity, line.order.returns) >= line.quantity) throw new StoreError('این تحویل برای اصلاح در دسترس نیست', 404)
    const mode = lineDeliveryMode(line)
    if (mode === 'FILES' || mode === 'CODES' && line.product?.codesWhenEmpty !== 'STAFF' || await tx.productDigitalCode.count({ where: { orderId, orderLine: line.line, returnedAt: null } })) throw new StoreError('اصلاح تحویل خودکار از مسیر مدیریت فایل یا تعویض کد انجام می‌شود', 409)
    const previous = deliveryVersion(line.delivery, version)
    if (!previous) throw new StoreError('نسخهٔ تحویل پیدا نشد', 404)
    // The target comes from the original confirmed request, never from a fresh
    // currentVersion+1. Published attachment rows are immutable, so replay hashes
    // remain stable even after later corrections exist.
    const uploads = await tx.orderDeliveryFile.findMany({ where: { orderId, ...(line.order.lines.length === 1 ? { OR: [{ lineId }, { lineId: null }] } : { lineId }) }, orderBy: { id: 'asc' }, select: { id: true, sha256: true, deliveryVersion: true } })
    const inherited = keepPreviousFiles ? uploads.filter(file => previous.fileIds ? previous.fileIds.includes(file.id) : file.deliveryVersion === null) : []
    const files = uploads.filter(file => file.deliveryVersion === targetVersion || inherited.some(old => old.id === file.id)).map(file => ({ id: file.id, sha256: file.sha256 }))
    if (files.length > 20 || !secret && !files.length) throw new StoreError('اطلاعات، توضیح یا فایل اصلاحیه را ثبت کنید')
    const hash = digitalFingerprint(JSON.stringify({ version, reason, secret, keepPreviousFiles, files }))
    const existing = await tx.orderLineDeliveryRevision.findUnique({ where: { requestKey } })
    if (existing) {
      if (existing.lineId !== lineId || existing.orderId !== orderId || existing.requestHash !== hash) throw new StoreError('شناسهٔ اصلاحیه برای اطلاعات دیگری استفاده شده است', 409)
      return (await customerOrderLineDeliveries(line.order.userId, orderId, false, tx)).find(row => row.lineId === lineId)!
    }
    if (!previous.valid || line.delivery.version !== version) throw new StoreError('تحویل هم‌زمان اصلاح شد؛ نسخهٔ تازه را بررسی کنید', 409)
    if (line.delivery.expiresAt && line.delivery.expiresAt <= new Date()) throw new StoreError('مدت اعتبار این تحویل پایان یافته است', 409)
    await (await import('@/modules/store/server/expert-operations')).assertExpertWorkCanComplete(tx, orderId)
    await (await import('@/modules/store/server/order-services')).assertOrderChargesSettled(tx, orderId)
    const claimed = await tx.orderLineDelivery.updateMany({ where: { lineId, orderId, version, erasedAt: null }, data: { version: { increment: 1 } } })
    if (claimed.count !== 1) throw new StoreError('تحویل هم‌زمان تغییر کرد؛ تازه کنید', 409)
    await tx.orderLineDeliveryRevision.create({ data: { lineId, orderId, version: targetVersion, reason, digitalDelivery: secret ? encryptDigitalDelivery(secret) : '', fileIds: JSON.stringify(files.map(file => file.id)), requestKey, requestHash: hash, createdBy: actor.id } })
    const ticket = await ensureOrderConversation(tx, orderId, line.order.userId, line.order.assigneeId)
    if (!await persistTicketReply(tx, ticket, actor.id, { message: `اصلاحیهٔ نسخهٔ ${targetVersion.toLocaleString('fa-IR')} برای «${line.name.slice(0, 100)}» ثبت شد. نسخهٔ تازه و سابقه در بخش تحویل این محصول در دسترس است؛ تأیید دریافت لازم نیست.`, staffReply: true, internal: false, responseRequired: false })) throw new StoreError('گفت‌وگو هم‌زمان تغییر کرد', 409)
    await tx.orderEvent.create({ data: { orderId, status: 'LINE_DELIVERED', actorId: actor.id, note: `اصلاحیهٔ نسخهٔ ${targetVersion} برای محصول «${line.name.slice(0, 100)}»` } })
    await createInboxEvent({ userId: line.order.userId, kind: 'PRODUCT_DELIVERED', dedupeKey: `store-line:${lineId}:revision:${targetVersion}`, titleFa: 'اصلاحیهٔ تحویل سفارش شما آماده است', titleEn: 'Delivery correction available', bodyFa: 'نسخهٔ تازه و سابقهٔ تحویل در سفارش شما در دسترس است.', href: `/dashboard/orders/${orderId}` }, tx)
    await auditAdminStrict({ req, actor, action: 'store.line.correct', targetType: 'order', targetId: orderId, metadata: { lineId, version: targetVersion, reason, files: files.length } }, tx)
    return (await customerOrderLineDeliveries(line.order.userId, orderId, false, tx)).find(row => row.lineId === lineId)!
  }, { timeout: 15000 })
}
