import { db } from '@/platform/database/prisma'
import type { Prisma } from '@prisma/client'
import { normalizeRating } from '@/modules/reviews/domain/reviews'
import { StoreError } from '@/modules/store/domain/store'
import type { FulfillmentQualityEvaluation, FulfillmentQualityLine } from '@/modules/store/domain/fulfillment-quality'
import { customerOrderLineDeliveries, type CustomerLineDelivery } from '@/modules/store/server/line-delivery'
import { lockOrderDispatch } from '@/modules/store/server/packing'

const scoreSelect = { rating: true, createdAt: true } as const
const lineSelect = {
  id: true,
  name: true,
  variantName: true,
  accountLabel: true,
  qualityEvaluation: { select: { ...scoreSelect, userId: true } },
} as const

type QualityLine = {
  id: number
  name: string
  variantName: string
  accountLabel: string
  qualityEvaluation: { rating: number; createdAt: Date; userId: number } | null
}

function qualityView(line: QualityLine, evaluation: QualityLine['qualityEvaluation'], accountLabel = line.accountLabel): FulfillmentQualityLine {
  return {
    lineId: line.id,
    name: line.name,
    variantName: line.variantName,
    accountLabel,
    rating: evaluation?.rating ?? null,
    recordedAt: evaluation?.createdAt.toISOString() ?? null,
  }
}

export async function buyerFulfillmentQuality(userId: number, orderId: number, deliveries?: readonly CustomerLineDelivery[], reader: Prisma.TransactionClient = db): Promise<FulfillmentQualityLine[]> {
  const owned = { orderId, sellerId: null, order: { userId, saleSource: 'ONLINE' } }
  const [lines, deliveryRows] = await Promise.all([
    reader.orderLine.findMany({ where: owned, select: lineSelect, orderBy: { line: 'asc' } }),
    deliveries ?? customerOrderLineDeliveries(userId, orderId, false, reader),
  ])
  const deliveryById = new Map(deliveryRows.map(line => [line.lineId, line]))
  return lines.flatMap(line => {
    const evaluation = line.qualityEvaluation?.userId === userId ? line.qualityEvaluation : null
    const delivery = deliveryById.get(line.id)
    if (!evaluation && (!delivery?.canEvaluate || line.qualityEvaluation)) return []
    return [qualityView(line, evaluation, delivery?.accountLabel)]
  })
}

/** Call only after the orders.manage guard. Rated rows remain readable after a return. */
export async function managerFulfillmentQuality(orderId: number): Promise<FulfillmentQualityLine[]> {
  const lines = await db.orderLine.findMany({
    where: { orderId, sellerId: null, order: { saleSource: 'ONLINE' }, qualityEvaluation: { isNot: null } },
    select: lineSelect,
    orderBy: { line: 'asc' },
  })
  return lines.map(line => qualityView(line, line.qualityEvaluation))
}

export async function rateFulfillmentQuality(userId: number, orderId: number, lineId: number, input: unknown): Promise<FulfillmentQualityEvaluation> {
  if (typeof input !== 'number') throw new StoreError('امتیاز باید بین ۱ تا ۵ باشد')
  const rating = normalizeRating(input)
  const where = { id: lineId, orderId, sellerId: null, order: { userId, saleSource: 'ONLINE', user: { status: 'ACTIVE', erasedAt: null } } }
  if (!await db.orderLine.findFirst({ where, select: { id: true } })) throw new StoreError('ردیف سفارش پیدا نشد', 404)
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, orderId)
    const line = await tx.orderLine.findFirst({
      where,
      select: { qualityEvaluation: { select: { ...scoreSelect, userId: true } } },
    })
    if (!line || line.qualityEvaluation && line.qualityEvaluation.userId !== userId) throw new StoreError('ردیف سفارش پیدا نشد', 404)
    const previous = line.qualityEvaluation
    if (previous) {
      if (previous.rating !== rating) throw new StoreError('امتیاز این ردیف قبلاً ثبت شده است. صفحه را تازه کنید.', 409)
      return { rating, recordedAt: previous.createdAt.toISOString() }
    }

    const [delivery] = await customerOrderLineDeliveries(userId, orderId, false, tx, { lineId })
    if (!delivery?.canEvaluate) throw new StoreError('ارزیابی پس از تحویل کامل این ردیف در دسترس است', 409)
    const saved = await tx.orderLineQualityEvaluation.create({ data: { lineId, userId, rating }, select: scoreSelect })
    return { rating: saved.rating, recordedAt: saved.createdAt.toISOString() }
  })
}
