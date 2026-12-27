import type { Prisma } from '@prisma/client'
import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { requirePerm } from '@/modules/identity/server/access'
import { auditAdminStrict } from '@/platform/audit/server'
import { composeDeliveryDetails, DeliveryDetailsError } from '@/modules/store/domain/delivery-details'
import { digitalFingerprint, encryptDigitalDelivery } from '@/modules/catalog/server/digital-delivery'
import { readPurchaseInfo } from '@/modules/store/domain/purchase-info'
import { lineDeliveryMode, returnedLineQuantity } from '@/modules/store/domain/line-delivery'
import { StoreError } from '@/modules/store/domain/store'
import { lockOrderDispatch } from '@/modules/store/server/packing'
import { lockOrderWork } from '@/modules/store/server/order-work'
import { ensureOrderConversation } from '@/modules/store/server/order-conversation/ticket'
import { persistTicketReply } from '@/modules/support/server/ticket-reply'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { customerOrderLineDeliveries } from './read'
import { canDeliverAfterPrerequisites } from './prerequisites'

type Actor = { id: number; email: string }
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value)

/** Compatibility bridge only for an unambiguous single-item legacy completion command. */
export async function prepareSingleLineCompletion(tx: Prisma.TransactionClient, orderId: number, secret: string, actorId: number | null) {
  const rows = await tx.orderLine.findMany({ where: { orderId }, include: { delivery: true } })
  const manual = rows.filter(row => row.kind === 'VIRTUAL' && row.deliveryMode === 'MANUAL' && !row.delivery)
  if (!manual.length) return
  if (rows.length !== 1 || manual.length !== 1) throw new StoreError('هر محصول مجازی را از بخش تحویل همان ردیف تکمیل کنید', 409, 'LINE_DELIVERY_REQUIRED')
  const line = manual[0], files = await tx.orderDeliveryFile.findMany({ where: { orderId, deliveryVersion: null, OR: [{ lineId: line.id }, { lineId: null }] }, select: { id: true } })
  if (await (await import('@/modules/store/server/order-services')).selectedOrderAlternative(tx, orderId)) {
    throw new StoreError('جایگزین انتخاب‌شده را از بخش تحویل همان ردیف ثبت کنید', 409, 'SERVICE_ALTERNATIVE_CONFIRMATION')
  }
  if (!secret && !files.length) throw new StoreError('نتیجه یا فایل این محصول را ثبت کنید', 400)
  const now = new Date(), days = readPurchaseInfo(line.purchaseInfo).validityDays
  await tx.orderLineDelivery.create({ data: { orderId, lineId: line.id, digitalDelivery: secret ? encryptDigitalDelivery(secret) : '', completionKey: `legacy-line:${line.id}`, completionHash: digitalFingerprint(JSON.stringify({ secret, files })), deliveredBy: actorId, deliveredAt: now, expiresAt: days ? new Date(now.getTime() + days * 86400000) : null } })
  await tx.orderDeliveryFile.updateMany({ where: { orderId, lineId: null }, data: { lineId: line.id } })
}

/** All-virtual completion reuses the established parent transition, never changes money. */
export async function finishVirtualLines(tx: Prisma.TransactionClient, orderId: number, actorId: number | null) {
  const order = await tx.order.findUnique({ where: { id: orderId }, select: { userId: true, productDelivery: { select: { status: true } } } })
  if (!order?.userId || !['PENDING', 'PROCESSING'].includes(order.productDelivery?.status || '')) return
  const states = await customerOrderLineDeliveries(order.userId, orderId, false, tx)
  if (!states.length || states.some(line => line.mode === 'PHYSICAL' || !['DELIVERED', 'EXPIRED', 'RETURNED'].includes(line.status))) return
  await (await import('@/modules/store/server/orders')).transitionOrder({ orderId, to: 'DELIVERED', actorId, note: 'تحویل همهٔ محصولات مجازی تکمیل شد' }, tx)
}

export async function completeOrderLine(req: NextRequest, actor: Actor, orderId: number, lineId: number, input: Record<string, unknown>) {
  if (!uuid(input.requestKey) || !Number.isSafeInteger(input.version) || Number(input.version) < 0) throw new StoreError('نسخه یا شناسهٔ ثبت نتیجه معتبر نیست')
  const requestKey = input.requestKey
  let secret = ''
  const raw = input.details && typeof input.details === 'object' && !Array.isArray(input.details) ? input.details as { items?: unknown; note?: unknown } : {}
  if (Array.isArray(raw.items) && raw.items.length || typeof raw.note === 'string' && raw.note.trim()) {
    try { secret = composeDeliveryDetails(raw) } catch (error) { if (error instanceof DeliveryDetailsError) throw new StoreError(error.message); throw error }
  }
  const explicitExpiry = input.expiresAt === undefined || input.expiresAt === null || input.expiresAt === '' ? null : typeof input.expiresAt === 'string' && Number.isFinite(Date.parse(input.expiresAt)) ? new Date(input.expiresAt) : undefined
  if (explicitExpiry === undefined) throw new StoreError('تاریخ اعتبار معتبر نیست')
  return db.$transaction(async tx => {
    const manager = await requirePerm(req, 'orders.manage', tx)
    const worker = manager || await requirePerm(req, 'store.orders.handle', tx)
    if (!worker || worker.id !== actor.id) throw new StoreError('دسترسی فعلی کافی نیست', 403)
    await lockOrderDispatch(tx, orderId)
    await lockOrderWork(tx, orderId, { actorId: actor.id, manager: !!manager })
    const line = await tx.orderLine.findFirst({ where: { id: lineId, orderId, kind: 'VIRTUAL' }, include: { delivery: true, product: { select: { digitalMode: true, codesWhenEmpty: true } }, order: { include: { invoice: true, productDelivery: true, returns: { where: { status: 'REFUNDED' }, select: { lines: true } } } } } })
    if (!line || line.order.userId === null || line.order.status !== 'PAID' || line.order.invoice?.status !== 'PAID' || ['CANCELLED', 'RETURNED'].includes(line.order.productDelivery?.status || '') || line.sellerStatus === 'CANCELLED' || returnedLineQuantity(line.line, line.quantity, line.order.returns) >= line.quantity) throw new StoreError('این محصول برای تحویل در دسترس نیست', 404)
    const mode = lineDeliveryMode(line)
    if (mode === 'FILES' || mode === 'CODES' && line.product?.codesWhenEmpty !== 'STAFF') throw new StoreError('این محصول از مسیر تحویل خودکار خودش آماده می‌شود', 409)
    if (await tx.productDigitalCode.count({ where: { orderId, orderLine: line.line, returnedAt: null } })) throw new StoreError('این ردیف کد تخصیص‌یافته دارد؛ از مسیر تعویض کد استفاده کنید', 409)
    const files = await tx.orderDeliveryFile.findMany({ where: { orderId, lineId, deliveryVersion: null }, orderBy: { id: 'asc' }, select: { id: true, sha256: true } })
    if (!secret && !files.length) throw new StoreError('توضیح انجام خدمت، اطلاعات تحویل یا فایل همین محصول را ثبت کنید')
    const services = await import('@/modules/store/server/order-services')
    const alternative = await services.selectedOrderAlternative(tx, orderId)
    if (alternative ? alternative.lineId !== lineId || input.alternativeId !== alternative.id : input.alternativeId !== undefined) {
      throw new StoreError('جایگزین انتخاب‌شده را در فرم تحویل همین ردیف بررسی و تأیید کنید', 409, 'SERVICE_ALTERNATIVE_CONFIRMATION')
    }
    const hash = digitalFingerprint(JSON.stringify({ secret, files, expiresAt: explicitExpiry?.toISOString() || null, ...(alternative ? { alternativeId: alternative.id } : {}) }))
    if (line.delivery) {
      if (line.delivery.completionKey !== requestKey || line.delivery.completionHash !== hash) throw new StoreError('نتیجه قبلاً ثبت شده است؛ اطلاعات نهایی بازنویسی نمی‌شود', 409)
      return (await customerOrderLineDeliveries(line.order.userId, orderId, true, tx)).find(row => row.lineId === lineId)!
    }
    if (input.version !== 0) throw new StoreError('این ردیف هم‌زمان تغییر کرد؛ تازه کنید', 409)
    await (await import('@/modules/store/server/input-amendments')).assertInputAmendmentsResolved(tx, orderId)
    if (!await canDeliverAfterPrerequisites(tx, orderId, lineId, line, line.order.userId)) {
      await (await import('@/modules/store/server/expert-operations')).assertExpertWorkCanComplete(tx, orderId)
    }
    await services.assertOrderChargesSettled(tx, orderId)
    const now = new Date(), days = readPurchaseInfo(line.purchaseInfo).validityDays
    const expiresAt = explicitExpiry || (days ? new Date(now.getTime() + days * 86400000) : null)
    if (expiresAt && (expiresAt <= now || expiresAt.getTime() > now.getTime() + 3650 * 86400000)) throw new StoreError('پایان اعتبار باید از اکنون تا ده سال آینده باشد')
    await tx.orderLineDelivery.create({ data: { orderId, lineId, digitalDelivery: secret ? encryptDigitalDelivery(secret) : '', completionKey: requestKey, completionHash: hash, deliveredBy: actor.id, deliveredAt: now, expiresAt } })
    await (await import('@/modules/store/server/secure-requests')).cancelLineSecureInputs(tx, orderId, lineId)
    const lineLabel = `${(alternative?.title || line.name).slice(0, 100)}${line.accountLabel ? ` · ${line.accountLabel}` : ''}`
    const message = `نتیجهٔ «${lineLabel}» ثبت شد؛ اطلاعات و فایل‌های این محصول در بخش تحویل آن در دسترس است. تأیید دریافت لازم نیست.`
    const ticket = await ensureOrderConversation(tx, orderId, line.order.userId, line.order.assigneeId)
    if (!await persistTicketReply(tx, ticket, actor.id, { message, staffReply: true, internal: false, responseRequired: false })) throw new StoreError('گفت‌وگو هم‌زمان تغییر کرد', 409)
    await tx.orderEvent.create({ data: { orderId, status: 'LINE_DELIVERED', actorId: actor.id, note: `محصول «${lineLabel}» تحویل شد` } })
    await createInboxEvent({ userId: line.order.userId, kind: 'PRODUCT_DELIVERED', dedupeKey: `store-line:${lineId}:delivered`, titleEn: 'Product delivered', titleFa: 'یکی از محصولات سفارش شما آماده شد', bodyFa: 'اطلاعات تحویل در سفارش و کتابخانهٔ محصولات مجازی شما در دسترس است.', href: `/dashboard/orders/${orderId}` }, tx)
    await finishVirtualLines(tx, orderId, actor.id)
    const remaining = await customerOrderLineDeliveries(line.order.userId, orderId, false, tx)
    if (!remaining.some(row => (row.mode === 'MANUAL' || row.staffFallback) && ['PENDING', 'PROCESSING', 'PARTIAL'].includes(row.status))) {
      await tx.orderSecureRequest.updateMany({ where: { orderId, status: { in: ['OPEN', 'ANSWERED'] } }, data: { status: 'CANCELLED', encryptedValue: '' } })
    }
    await auditAdminStrict({ req, actor, action: 'store.line.complete', targetType: 'order', targetId: orderId, metadata: { lineId, files: files.length, expiresAt: expiresAt?.toISOString() || null, ...(alternative ? { alternativeId: alternative.id } : {}) } }, tx)
    return (await customerOrderLineDeliveries(line.order.userId, orderId, true, tx)).find(row => row.lineId === lineId)!
  }, { timeout: 15000 })
}
