import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { auditAdminStrict } from '@/platform/audit/server'
import { requirePerm } from '@/modules/identity/server/access'
import { eligibleProductOrderIds } from '@/modules/catalog/server/purchase-eligibility'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { FILE_RECALL_REASONS } from '@/modules/store/domain/file-recall'
import { revisionFileIds } from '@/modules/store/domain/delivery-revisions'
import { StoreError } from '@/modules/store/domain/store'
import { lockOrderDispatch } from '@/modules/store/server/packing'

export function fileRecallReason(reason: unknown) {
  if (typeof reason !== 'string' || !Object.hasOwn(FILE_RECALL_REASONS, reason)) throw new StoreError('دلیل فراخوان فایل را انتخاب کنید')
  return reason
}

async function notifyFileRecall(tx: Prisma.TransactionClient, source: 'catalog' | 'delivery', id: number, orderId: number, userId: number, actorId?: number) {
  await tx.orderEvent.create({ data: {
    orderId, actorId, status: 'DELIVERY_FILE_RECALLED', note: 'دریافت یکی از فایل‌های این سفارش متوقف شد. فایل جایگزین از همین سفارش قابل پیگیری است.', visible: true,
  } })
  await createInboxEvent({
    userId, kind: 'PRODUCT_RECALL', dedupeKey: `store-file-recall:${source}:${id}:${orderId}`,
    titleEn: 'An order attachment has been recalled', titleFa: 'یکی از فایل‌های سفارش شما فراخوان شد',
    bodyFa: 'وضعیت فایل را در جزئیات سفارش ببینید.', href: `/dashboard/orders/${orderId}`, channels: [],
  }, tx)
}

export async function recallOrderFile(req: NextRequest, orderId: number, fileId: number, rawReason: unknown) {
  const reason = fileRecallReason(rawReason)
  return db.$transaction(async tx => {
    const actor = await requirePerm(req, 'orders.manage', tx)
    if (!actor) throw new StoreError('فقط مدیر سفارش می‌تواند فایل را فراخوان کند', 403)
    await lockOrderDispatch(tx, orderId)
    const file = await tx.orderDeliveryFile.findFirst({
      where: { id: fileId, orderId, order: { status: 'PAID', invoice: { status: 'PAID' } } },
      select: {
        recalledAt: true, recallReason: true, lineId: true, deliveryVersion: true,
        line: { select: { delivery: { select: { id: true } } } },
        order: { select: { userId: true, productDelivery: { select: { status: true } } } },
      },
    })
    if (!file) throw new StoreError('فایل این سفارش در دسترس نیست', 404)
    if (file.recalledAt) {
      if (reason !== file.recallReason) throw new StoreError('دلیل فراخوان پیش‌تر ثبت شده است', 409)
      return
    }
    if (file.deliveryVersion) {
      const version = await tx.orderLineDeliveryRevision.findFirst({
        where: { orderId, lineId: file.lineId!, version: file.deliveryVersion }, select: { fileIds: true },
      })
      if (!version || !revisionFileIds(version.fileIds).includes(fileId)) throw new StoreError('ابتدا فایل باید در نسخهٔ تحویل منتشر شده باشد', 409)
    } else if (file.lineId ? !file.line?.delivery : file.order.productDelivery?.status !== 'DELIVERED') {
      throw new StoreError('فقط فایل منتشرشده فراخوان می‌شود', 409)
    }
    const claimed = await tx.orderDeliveryFile.updateMany({ where: { id: fileId, orderId, recalledAt: null },
      data: { recalledAt: new Date(), recallReason: reason } })
    if (!claimed.count) throw new StoreError('فایل هم‌زمان تغییر کرد', 409)
    if (file.order.userId) await notifyFileRecall(tx, 'delivery', fileId, orderId, file.order.userId, actor.id)
    await auditAdminStrict({ req, actor, action: 'store.order.file.recall', targetType: 'order', targetId: orderId, metadata: { fileId, reason } }, tx)
  })
}

export const pendingCatalogFileRecall = {
  recallProcessedAt: null,
  file: { recalledAt: { not: null } },
} satisfies Prisma.OrderProductFileAccessWhereInput

export async function notifyCatalogFileRecalls(checkpoint: () => Promise<void>) {
  const accesses = await db.orderProductFileAccess.findMany({
    where: pendingCatalogFileRecall, take: 25, orderBy: [{ fileId: 'asc' }, { orderId: 'asc' }],
    select: { fileId: true, orderId: true, file: { select: { productId: true } } },
  })
  for (const { fileId, orderId, file } of accesses) {
    await checkpoint()
    await db.$transaction(async tx => {
      await lockOrderDispatch(tx, orderId)
      const claimed = await tx.orderProductFileAccess.updateMany({
        where: { fileId, orderId, ...pendingCatalogFileRecall }, data: { recallProcessedAt: new Date() },
      })
      if (!claimed.count) return
      const order = await tx.order.findFirst({
        where: { id: orderId, status: 'PAID', invoice: { status: 'PAID' }, user: { status: 'ACTIVE', erasedAt: null } }, select: { userId: true },
      })
      if (order?.userId && (await eligibleProductOrderIds(order.userId, file.productId, false, orderId, tx)).length) {
        await notifyFileRecall(tx, 'catalog', fileId, orderId, order.userId)
      }
    })
  }
}
