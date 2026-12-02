import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { auditAdminStrict, type AdminAuditInput } from '@/platform/audit/server'
import { StoreError } from '@/modules/store/domain/store'
import { lockOrderWork, type OrderWorkScope } from '@/modules/store/server/order-work'
import { VIRTUAL_ORDER } from '@/modules/store/server/staff-delivery'
import type { DeliveryFileView } from '@/modules/store/domain/delivery-details'
import { lineDeliveryMode } from '@/modules/store/domain/line-delivery'

/**
 * Files a specialist hands the buyer of a virtual order with its delivery (owner 2026-11-12): a text file, an archive,
 * anything the media size limit allows. The blobs are private (media/server/private-files); the order's specialist (or
 * an orders manager) attaches and removes them, and the buyer downloads them only while the order is delivered.
 */

export const MAX_DELIVERY_FILES = 20
const view = (row: { id: number; label: string; filename: string; sizeBytes: bigint }): DeliveryFileView => ({ id: row.id, label: row.label, filename: row.filename, sizeBytes: row.sizeBytes.toString() })
const listOf = async (orderId: number, reader: Prisma.TransactionClient = db, lineId?: number) => (await reader.orderDeliveryFile.findMany({ where: { orderId, ...(lineId ? { lineId } : {}) }, orderBy: { id: 'asc' }, select: { id: true, label: true, filename: true, sizeBytes: true } })).map(view)

export const orderDeliveryFiles = (orderId: number) => listOf(orderId)
export async function visibleOrderDeliveryFiles(orderId: number, actorId: number, manager: boolean, lineId?: number) {
  if (!await db.order.count({ where: { id: orderId, ...(!manager ? { assigneeId: actorId, status: 'PAID' } : {}) } })) throw new StoreError('فایل‌های این سفارش در دسترس نیست', 403)
  if (lineId && !await db.orderLine.count({ where: { id: lineId, orderId, kind: 'VIRTUAL' } })) throw new StoreError('ردیف سفارش پیدا نشد', 404)
  return listOf(orderId, db, lineId)
}

type Audit = { req: NextRequest; actor: AdminAuditInput['actor'] }

/** The blob is already written; the row and the audit commit together, or the caller discards the blob. */
export async function addOrderDeliveryFile(audit: Audit, orderId: number, scope: OrderWorkScope, upload: { storageKey: string; sizeBytes: bigint; sha256: string; filename: string }, label?: string | null, lineId?: number) {
  return db.$transaction(async tx => {
    await lockOrderWork(tx, orderId, scope)
    const order = await tx.order.findFirst({ where: { id: orderId, status: 'PAID', ...(lineId ? { lines: { some: { id: lineId, kind: 'VIRTUAL' } } } : VIRTUAL_ORDER) }, select: { productDelivery: { select: { status: true, completionKey: true } }, lines: { select: { id: true, line: true, kind: true, deliveryMode: true, product: { select: { digitalMode: true, codesWhenEmpty: true } } } }, _count: { select: { deliveryFiles: true } } } })
    if (!order) throw new StoreError('فایل تحویل فقط برای سفارش مجازیِ پرداخت‌شده است', 404)
    if (lineId) {
      const line = order.lines.find(row => row.id === lineId)!, mode = lineDeliveryMode(line)
      if (mode === 'FILES' || mode === 'CODES' && (line.product?.codesWhenEmpty !== 'STAFF' || await tx.productDigitalCode.count({ where: { orderId, orderLine: line.line, returnedAt: null } }))) throw new StoreError('فایل این ردیف از مسیر تحویل خودکار محصول مدیریت می‌شود', 409)
    }
    if (lineId ? await tx.orderLineDelivery.count({ where: { lineId, orderId } }) : order.productDelivery?.completionKey) throw new StoreError('نتیجهٔ نهایی ثبت شده و فایل‌های آن قابل تغییر نیست', 409)
    if (!lineId && order.lines.filter(line => line.kind === 'VIRTUAL' && line.deliveryMode).length > 1) throw new StoreError('ابتدا محصولی را که فایل به آن تعلق دارد انتخاب کنید', 409)
    if (['CANCELLED', 'RETURNED'].includes(order.productDelivery?.status || '')) throw new StoreError('این سفارش بسته شده است', 409)
    if (order._count.deliveryFiles >= MAX_DELIVERY_FILES) throw new StoreError(`هر سفارش حداکثر ${MAX_DELIVERY_FILES.toLocaleString('fa-IR')} فایل تحویل دارد`)
    const row = await tx.orderDeliveryFile.create({ data: { orderId, lineId: lineId || null, ...upload, label: (label || '').trim().slice(0, 180) || upload.filename } })
    await auditAdminStrict({ ...audit, action: 'store.order.file.add', targetType: 'order', targetId: orderId, metadata: { fileId: row.id, filename: upload.filename, sizeBytes: upload.sizeBytes.toString(), sha256: upload.sha256 } }, tx)
    return listOf(orderId, tx, lineId)
  })
}

/** Returns the storage key to discard once the row is gone. */
export async function removeOrderDeliveryFile(audit: Audit, orderId: number, fileId: number, scope: OrderWorkScope, lineId?: number) {
  return db.$transaction(async tx => {
    await lockOrderWork(tx, orderId, scope)
    const row = await tx.orderDeliveryFile.findFirst({ where: { id: fileId, orderId, ...(lineId ? { lineId } : {}) }, select: { id: true, lineId: true, storageKey: true, filename: true } })
    if (!row) throw new StoreError('فایل پیدا نشد', 404)
    if (row.lineId ? await tx.orderLineDelivery.count({ where: { orderId, lineId: row.lineId } }) : await tx.productDelivery.count({ where: { orderId, completionKey: { not: null } } })) throw new StoreError('فایل نتیجهٔ نهایی قابل حذف نیست', 409)
    await tx.orderDeliveryFile.delete({ where: { id: row.id } })
    await auditAdminStrict({ ...audit, action: 'store.order.file.remove', targetType: 'order', targetId: orderId, metadata: { fileId, filename: row.filename } }, tx)
    return { files: await listOf(orderId, tx, lineId), storageKey: row.storageKey }
  })
}

/** The buyer's own delivered virtual order only; a cancelled or returned order closes its files again. */
const buyerScope = (userId: number, orderId: number): Prisma.OrderDeliveryFileWhereInput => ({ orderId, order: { is: { userId, status: 'PAID', invoice: { is: { status: 'PAID' } }, returns: { none: { status: 'REFUNDED' } }, productDelivery: { is: { status: 'DELIVERED' } }, ...VIRTUAL_ORDER } } })
export const buyerDeliveryFiles = async (userId: number, orderId: number) => (await db.orderDeliveryFile.findMany({ where: { ...buyerScope(userId, orderId), lineId: null }, orderBy: { id: 'asc' }, select: { id: true, label: true, filename: true, sizeBytes: true } })).map(view)
export async function buyerDeliveryFile(userId: number, orderId: number, fileId: number) {
  const file = await db.orderDeliveryFile.findFirst({ where: { id: fileId, orderId, order: { is: { userId, status: 'PAID', invoice: { is: { status: 'PAID' } } } } }, select: { lineId: true, storageKey: true, filename: true, sizeBytes: true } })
  if (!file) return null
  if (file.lineId) {
    const lines = await (await import('@/modules/store/server/line-delivery')).customerOrderLineDeliveries(userId, orderId)
    return lines.some(line => line.lineId === file.lineId && line.canAccess) ? file : null
  }
  return await db.orderDeliveryFile.count({ where: { id: fileId, ...buyerScope(userId, orderId) } }) ? file : null
}
