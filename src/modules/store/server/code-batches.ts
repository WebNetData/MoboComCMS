import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { auditAdminStrict } from '@/platform/audit/server'
import { lockProduct, syncCodeStock } from '@/modules/catalog/server/code-stock'
import { requirePerm } from '@/modules/identity/server/access'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { CODE_RECALL_REASONS } from '@/modules/store/domain/code-batches'
import { StoreError } from '@/modules/store/domain/store'

export async function orderHasPendingCodeRecall(orderId: number, reader: Prisma.TransactionClient = db) {
  return !!await reader.productDigitalCode.findFirst({
    where: { orderId, returnedAt: null, recalledAt: { not: null } }, select: { id: true },
  })
}

export async function listCodeBatches(productId: number, before?: number) {
  const rows = await db.storeCodeBatch.findMany({
    where: { productId, ...(before && { id: { lt: before } }) }, orderBy: { id: 'desc' }, take: 31,
    select: { id: true, variantId: true, createdAt: true, recalledAt: true, recallReason: true, _count: { select: { codes: true } } },
  })
  return { batches: rows.slice(0, 30), nextBatch: rows.length > 30 ? rows[29].id : null }
}

export async function codeBatchOrders(productId: number, batchId: number) {
  const batch = await db.storeCodeBatch.findFirst({ where: { productId, id: batchId }, select: { recalledAt: true, recallReason: true } })
  if (!batch) throw new StoreError('سری کد پیدا نشد', 404)
  const codes = await db.productDigitalCode.findMany({
    where: { productId, batchId, orderId: { not: null } }, orderBy: { id: 'asc' },
    select: { id: true, orderId: true, orderLine: true, returnedAt: true },
  })
  const paidOrders = new Map((await db.order.findMany({
    where: { id: { in: codes.flatMap(code => code.orderId ? [code.orderId] : []) }, status: 'PAID', invoice: { status: 'PAID' } },
    select: { id: true, saleSource: true },
  })).map(order => [order.id, order]))
  const orders = codes.map(code => ({
    codeId: code.id, orderId: code.orderId, line: code.orderLine, returned: !!code.returnedAt,
    canReplace: !!batch.recalledAt && !code.returnedAt && paidOrders.get(code.orderId!)?.saleSource === 'ONLINE',
  }))
  return { batch, orders }
}

export async function recallCodeBatch(req: NextRequest, productId: number, batchId: number, reason: unknown) {
  if (typeof reason !== 'string' || !Object.hasOwn(CODE_RECALL_REASONS, reason)) throw new StoreError('دلیل فراخوان را انتخاب کنید')
  return db.$transaction(async tx => {
    const actor = await requirePerm(req, 'cms.products', tx)
    if (!actor) throw new StoreError('دسترسی فعلی کافی نیست', 403)
    await lockProduct(tx, productId)
    const batch = await tx.storeCodeBatch.findFirst({ where: { productId, id: batchId }, select: { recalledAt: true, recallReason: true } })
    if (!batch) throw new StoreError('سری کد پیدا نشد', 404)
    if (batch.recalledAt) {
      if (reason !== batch.recallReason) throw new StoreError('دلیل فراخوان قبلاً ثبت شده است', 409)
      return { replayed: true, stock: (await tx.product.findUniqueOrThrow({ where: { id: productId }, select: { stock: true } })).stock }
    }

    const now = new Date()
    const claimed = await tx.storeCodeBatch.updateMany({ where: { id: batchId, productId, recalledAt: null }, data: { recalledAt: now, recallReason: reason } })
    if (!claimed.count) throw new StoreError('فراخوان هم‌زمان ثبت شد؛ صفحه را تازه کنید', 409)
    const quarantined = await tx.productDigitalCode.updateMany({ where: { batchId, productId, recalledAt: null }, data: { recalledAt: now } })
    const codes = await tx.productDigitalCode.findMany({ where: { batchId, productId, orderId: { not: null }, returnedAt: null }, select: { orderId: true } })
    const orderIds = [...new Set(codes.flatMap(row => row.orderId ? [row.orderId] : []))]
    const orders = await tx.order.findMany({
      where: { id: { in: orderIds }, status: 'PAID', invoice: { status: 'PAID' } },
      select: { id: true, userId: true },
    })
    const { refreshCodeDelivery } = await import('./digital-codes')
    for (const order of orders) {
      await refreshCodeDelivery(order.id, tx)
      await tx.orderEvent.create({ data: {
        orderId: order.id, status: 'CODE_BATCH_RECALLED', note: 'یک کد سفارش فراخوان شد؛ پشتیبانی فروشگاه وضعیت جایگزینی را پیگیری می‌کند.', visible: true, actorId: actor.id,
      } })
      if (order.userId) await createInboxEvent({
        userId: order.userId, kind: 'PRODUCT_RECALL', dedupeKey: `store-code-recall:${batchId}:${order.id}`,
        titleEn: 'An order code has been recalled', titleFa: 'یکی از کدهای سفارش شما فراخوان شد',
        bodyFa: 'جزئیات پیگیری و جایگزینی را در سفارش ببینید.', href: `/dashboard/orders/${order.id}`, channels: [],
      }, tx)
    }
    const stock = await syncCodeStock(tx, productId)
    await auditAdminStrict({
      req, actor, action: 'store.product.codes.recall', targetType: 'product', targetId: productId,
      metadata: { batchId, reason, quarantined: quarantined.count, affectedOrders: orders.length },
    }, tx)
    return { replayed: false, stock, affectedOrders: orders.length }
  }, { timeout: 15_000 })
}
