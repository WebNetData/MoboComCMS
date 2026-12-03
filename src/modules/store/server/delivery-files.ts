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
const view = (row: { id: number; label: string; filename: string; sizeBytes: bigint | string }): DeliveryFileView => ({ id: row.id, label: row.label, filename: row.filename, sizeBytes: row.sizeBytes.toString() })
const listOf = async (orderId: number, reader: Prisma.TransactionClient = db, lineId?: number, deliveryVersion?: number) => {
  const rows = await reader.orderDeliveryFile.findMany({
    where: { orderId, ...(lineId ? { lineId } : {}), ...(deliveryVersion ? { deliveryVersion } : {}) },
    orderBy: { id: 'asc' },
    select: { id: true, label: true, filename: true, sizeBytes: true, integrityStatus: true, integrityCheckedAt: true, recalledAt: true, recallReason: true },
  })
  return rows.map(row => ({
    ...view(row), integrityStatus: row.integrityStatus, integrityCheckedAt: row.integrityCheckedAt,
    recalledAt: row.recalledAt, recallReason: row.recallReason,
  }))
}

export const orderDeliveryFiles = async (orderId: number) => (await listOf(orderId)).filter(file => !file.recalledAt).map(view)
export async function visibleOrderDeliveryFiles(orderId: number, actorId: number, manager: boolean, lineId?: number, deliveryVersion?: number) {
  if (!await db.order.count({ where: { id: orderId, ...(!manager ? { assigneeId: actorId, status: 'PAID' } : {}) } })) throw new StoreError('فایل‌های این سفارش در دسترس نیست', 403)
  if (lineId && !await db.orderLine.count({ where: { id: lineId, orderId, kind: 'VIRTUAL' } })) throw new StoreError('ردیف سفارش پیدا نشد', 404)
  return listOf(orderId, db, lineId, deliveryVersion)
}

type Audit = { req: NextRequest; actor: AdminAuditInput['actor'] }

/** The blob is already written; the row and the audit commit together, or the caller discards the blob. */
export async function addOrderDeliveryFile(audit: Audit, orderId: number, scope: OrderWorkScope, upload: { storageKey: string; sizeBytes: bigint; sha256: string; filename: string }, label?: string | null, lineId?: number, deliveryVersion?: number) {
  return db.$transaction(async tx => {
    await lockOrderWork(tx, orderId, scope)
    const order = await tx.order.findFirst({ where: { id: orderId, status: 'PAID', ...(lineId ? { lines: { some: { id: lineId, kind: 'VIRTUAL' } } } : VIRTUAL_ORDER) }, select: { userId: true, productDelivery: { select: { status: true, completionKey: true } }, lines: { select: { id: true, line: true, kind: true, deliveryMode: true, product: { select: { digitalMode: true, codesWhenEmpty: true } } } }, _count: { select: { deliveryFiles: true } } } })
    if (!order) throw new StoreError('فایل تحویل فقط برای سفارش مجازیِ پرداخت‌شده است', 404)
    if (lineId) {
      const line = order.lines.find(row => row.id === lineId)!, mode = lineDeliveryMode(line)
      if (mode === 'FILES' || mode === 'CODES' && (line.product?.codesWhenEmpty !== 'STAFF' || await tx.productDigitalCode.count({ where: { orderId, orderLine: line.line, returnedAt: null } }))) throw new StoreError('فایل این ردیف از مسیر تحویل خودکار محصول مدیریت می‌شود', 409)
    }
    const receipt = lineId ? await tx.orderLineDelivery.findFirst({ where: { lineId, orderId } }) : null
    if (deliveryVersion) {
      const current = order.userId && lineId ? (await (await import('@/modules/store/server/line-delivery')).customerOrderLineDeliveries(order.userId, orderId, false, tx)).find(line => line.lineId === lineId) : null
      if (!current?.canRevise || !receipt || deliveryVersion !== receipt.version + 1 || deliveryVersion > 50) throw new StoreError('نسخهٔ اصلاحیه هم‌زمان تغییر کرده یا در دسترس نیست', 409)
    } else if (receipt || !lineId && order.productDelivery?.completionKey) throw new StoreError('نتیجهٔ نهایی ثبت شده و فایل‌های آن قابل تغییر نیست', 409)
    if (!lineId && order.lines.filter(line => line.kind === 'VIRTUAL' && line.deliveryMode).length > 1) throw new StoreError('ابتدا محصولی را که فایل به آن تعلق دارد انتخاب کنید', 409)
    if (['CANCELLED', 'RETURNED'].includes(order.productDelivery?.status || '')) throw new StoreError('این سفارش بسته شده است', 409)
    if (order._count.deliveryFiles >= MAX_DELIVERY_FILES) throw new StoreError(`هر سفارش حداکثر ${MAX_DELIVERY_FILES.toLocaleString('fa-IR')} فایل تحویل دارد`)
    const row = await tx.orderDeliveryFile.create({ data: { orderId, lineId: lineId || null, deliveryVersion: deliveryVersion || null, ...upload, label: (label || '').trim().slice(0, 180) || upload.filename } })
    await auditAdminStrict({ ...audit, action: 'store.order.file.add', targetType: 'order', targetId: orderId, metadata: { fileId: row.id, filename: upload.filename, sizeBytes: upload.sizeBytes.toString(), sha256: upload.sha256 } }, tx)
    return listOf(orderId, tx, lineId, deliveryVersion)
  })
}

/** Returns the storage key to discard once the row is gone. */
export async function removeOrderDeliveryFile(audit: Audit, orderId: number, fileId: number, scope: OrderWorkScope, lineId?: number, deliveryVersion?: number) {
  return db.$transaction(async tx => {
    await lockOrderWork(tx, orderId, scope)
    const row = await tx.orderDeliveryFile.findFirst({ where: { id: fileId, orderId, ...(lineId ? { lineId } : {}) }, select: { id: true, lineId: true, deliveryVersion: true, storageKey: true, filename: true } })
    if (!row) throw new StoreError('فایل پیدا نشد', 404)
    const receipt = row.lineId ? await tx.orderLineDelivery.findFirst({ where: { orderId, lineId: row.lineId } }) : null
    if (row.deliveryVersion) {
      if (!receipt || row.deliveryVersion !== deliveryVersion || row.deliveryVersion !== receipt.version + 1 || receipt.erasedAt) throw new StoreError('فایل نسخهٔ منتشرشده قابل حذف نیست', 409)
    } else if (receipt || !row.lineId && await tx.productDelivery.count({ where: { orderId, completionKey: { not: null } } })) throw new StoreError('فایل نتیجهٔ نهایی قابل حذف نیست', 409)
    await tx.orderDeliveryFile.delete({ where: { id: row.id } })
    await auditAdminStrict({ ...audit, action: 'store.order.file.remove', targetType: 'order', targetId: orderId, metadata: { fileId, filename: row.filename } }, tx)
    return { files: await listOf(orderId, tx, lineId, deliveryVersion), storageKey: row.storageKey }
  })
}

/** The buyer's own delivered virtual order only; a cancelled or returned order closes its files again. */
const buyerScope = (userId: number, orderId: number): Prisma.OrderDeliveryFileWhereInput => ({ orderId, deliveryVersion: null, recalledAt: null, order: { is: { userId, status: 'PAID', invoice: { is: { status: 'PAID' } }, returns: { none: { status: 'REFUNDED' } }, productDelivery: { is: { status: 'DELIVERED' } }, ...VIRTUAL_ORDER } } })
export const buyerDeliveryFiles = async (userId: number, orderId: number) => (await db.orderDeliveryFile.findMany({ where: { ...buyerScope(userId, orderId), lineId: null }, orderBy: { id: 'asc' }, select: { id: true, label: true, filename: true, sizeBytes: true } })).map(view)
export async function buyerDeliveryFile(userId: number, orderId: number, fileId: number, version?: number) {
  const file = await db.orderDeliveryFile.findFirst({ where: { id: fileId, orderId, recalledAt: null, order: { is: { userId, status: 'PAID', invoice: { is: { status: 'PAID' } } } } }, select: { lineId: true, storageKey: true, filename: true, sizeBytes: true, order: { select: { lines: { select: { id: true, delivery: { select: { id: true } } } } } } } })
  if (!file) return null
  const lineId = file.lineId || (file.order.lines.length === 1 && file.order.lines[0].delivery ? file.order.lines[0].id : null)
  if (lineId) {
    const lines = await (await import('@/modules/store/server/line-delivery')).customerOrderLineDeliveries(userId, orderId, true, db, version ? { lineId, version } : undefined)
    return lines.some(line => line.lineId === lineId && line.canAccess && line.files.some(item => item.id === fileId)) ? file : null
  }
  if (version && version !== 1) return null
  return await db.orderDeliveryFile.count({ where: { id: fileId, ...buyerScope(userId, orderId) } }) ? file : null
}
