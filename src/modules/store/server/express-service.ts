import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { logEvent } from '@/platform/observability/logger'
import { isModuleEnabled } from '@/extensions/server/modules'
import { creditStoreAdjustment } from '@/modules/billing/server/store-adjustments'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { readJsonSetting } from '@/modules/settings/server'
import { normalizeExpertOperationsPolicy } from '@/modules/store/domain/expert-operations'
import { expressStartDeadline, expressTerms, type ExpressTerms } from '@/modules/store/domain/express-service'
import { readPurchaseInfo } from '@/modules/store/domain/purchase-info'
import { StoreError } from '@/modules/store/domain/store'
import { listEligibleExperts } from './expert-operations/routing'
import { holdExpressSlot } from './expert-operations/express-capacity'
import { assignOrder } from './order-work'

type Tx = Prisma.TransactionClient
type ExpressLine = {
  productId: number
  sellerId: number | null
  deliveryMode: string
  quantity: number
  kind: string
  purchaseInfo: string
}
type Quote = { terms: ExpressTerms; expertId: number; productId: number; currency: string }

async function configuredTerms(productId: number, currency: string, reader: Tx) {
  const policy = normalizeExpertOperationsPolicy(await readJsonSetting('store.expert-operations.v1', reader))
  const template = policy.templates.find(row => row.productId === productId)
  const express = template?.express
  const skill = template?.steps[0]?.skill
  if (!express || express.currency !== currency || !skill) return null
  const { currency: _currency, ...terms } = express
  return { terms, skill }
}

export async function quoteStoreExpress(lines: ExpressLine[], currency: string) {
  const [line] = lines
  if (lines.length !== 1 || line.quantity !== 1 || line.kind !== 'VIRTUAL' || line.sellerId !== null ||
    line.deliveryMode !== 'MANUAL' || readPurchaseInfo(line.purchaseInfo).preorder) return null
  const configuration = await configuredTerms(line.productId, currency, db)
  if (!configuration) return null
  const experts = await listEligibleExperts(db, { productId: line.productId, skill: configuration.skill })
  const available = experts.find(expert => expert.workload < expert.capacity)
  if (!available) return null
  return { terms: configuration.terms, expertId: available.userId, productId: line.productId, currency }
}

export async function reserveStoreExpress(tx: Tx, orderId: number, quote: Quote) {
  const configuration = await configuredTerms(quote.productId, quote.currency, tx)
  if (!configuration || JSON.stringify(configuration.terms) !== JSON.stringify(quote.terms)) {
    throw new StoreError('شرایط سرویس فوری تغییر کرده است. سفارش را دوباره بررسی کنید.', 409, 'REVIEW_CHANGED')
  }
  return holdExpressSlot(tx, { orderId, ...quote })
}

export async function startStoreExpressClock(tx: Tx, slot: Awaited<ReturnType<typeof reserveStoreExpress>>, paidAt: Date) {
  if (paidAt >= slot.holdUntil) throw new StoreError('مهلت ظرفیت سرویس فوری گذشته است', 409, 'EXPRESS_HOLD_CHANGED')
  const deadlineAt = expressStartDeadline(paidAt, expressTerms(JSON.parse(slot.terms)))
  const claimed = await tx.storeExpressSlot.updateMany({
    where: { orderId: slot.orderId, holdUntil: slot.holdUntil, deadlineAt: null },
    data: { deadlineAt },
  })
  if (claimed.count !== 1) throw new StoreError('رزرو سرویس فوری تغییر کرده است', 409, 'EXPRESS_HOLD_CHANGED')
}

export async function assignReservedExpressOrder(orderId: number, now = new Date()) {
  const slot = await db.storeExpressSlot.findFirst({
    where: { orderId, deadlineAt: { gt: now }, resolvedAt: null,
      order: { status: 'PAID', assigneeId: null, productDelivery: { status: { in: ['PENDING', 'PROCESSING'] } } } },
    select: { expertId: true },
  })
  if (!slot) return false
  try {
    await assignOrder(orderId, slot.expertId, { actorId: slot.expertId, manager: false }, {
      expert: { expectedAssigneeId: null },
      beforeWrite: async () => {},
      commit: async (tx) => {
        await createInboxEvent({
          userId: slot.expertId, kind: 'STORE_EXPERT_FOLLOWUP', dedupeKey: `store-express-assign:${orderId}`,
          titleEn: 'Express order assigned', titleFa: 'سفارش فوری به شما واگذار شد',
          bodyFa: 'مهلت شروع کار را در سفارش بررسی کنید.', href: `/admin/store/orders/${orderId}`,
        }, tx)
      },
    })
    return true
  } catch (error) {
    if (error instanceof StoreError || (error as { code?: string })?.code === 'P2034') return false
    throw error
  }
}

export async function resolveExpressDeadline(orderId: number, now = new Date()) {
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`
    const slot = await tx.storeExpressSlot.findUnique({ where: { orderId }, include: {
      order: { select: { status: true, userId: true, storeWorkStartedAt: true, invoice: { select: { status: true } } } },
    } })
    if (!slot?.deadlineAt || slot.resolvedAt || slot.deadlineAt > now) return false
    const order = slot.order
    const missed = order.status === 'PAID' && order.invoice?.status === 'PAID' && order.userId !== null &&
      (!order.storeWorkStartedAt || order.storeWorkStartedAt > slot.deadlineAt)
    if (missed) {
      await creditStoreAdjustment(tx, {
        orderId, amountMinor: slot.surchargeMinor, currency: slot.currency, reason: 'EXPRESS_DEADLINE',
        key: String(orderId), actorUserId: null,
      })
      await tx.orderEvent.create({ data: {
        orderId, status: 'EXPRESS_COMPENSATED', visible: true, note: 'هزینهٔ سرویس فوری به کیف پول شما برگشت. سفارش در صف رسیدگی می‌ماند.',
      } })
      await createInboxEvent({
        userId: order.userId!, kind: 'ORDER_REFUND', dedupeKey: `store-express-deadline:${orderId}`,
        titleEn: 'Express surcharge refunded', titleFa: 'هزینهٔ سرویس فوری برگشت',
        bodyFa: 'هزینهٔ سرویس فوری به کیف پول شما برگشت و رسیدگی به سفارش ادامه دارد.', href: `/dashboard/orders/${orderId}`,
      }, tx)
    }
    const claim = await tx.storeExpressSlot.updateMany({
      where: { orderId, deadlineAt: slot.deadlineAt, resolvedAt: null },
      data: { resolvedAt: now, ...(missed && { compensatedAt: now }) },
    })
    if (claim.count !== 1) throw new StoreError('وضعیت مهلت سرویس فوری تغییر کرده است', 409)
    return missed
  })
}

export async function runStoreExpressOperations(limit = 20, now = new Date()) {
  if (!await isModuleEnabled('store')) return { assigned: 0, compensated: 0, failed: 0 }
  const take = Math.max(1, Math.min(100, Math.trunc(limit)))
  const [due, pending] = await Promise.all([
    db.storeExpressSlot.findMany({ where: { deadlineAt: { lte: now }, resolvedAt: null }, orderBy: { deadlineAt: 'asc' }, take, select: { orderId: true } }),
    db.storeExpressSlot.findMany({
      where: { deadlineAt: { gt: now }, resolvedAt: null, order: { assigneeId: null, status: 'PAID', productDelivery: { status: { in: ['PENDING', 'PROCESSING'] } } } },
      orderBy: { deadlineAt: 'asc' }, take, select: { orderId: true },
    }),
  ])
  let assigned = 0, compensated = 0, failed = 0
  for (const { orderId } of pending) {
    try { if (await assignReservedExpressOrder(orderId, now)) assigned++ }
    catch (error) { failed++; logEvent('error', 'store.express_assign_failed', { orderId, error }) }
  }
  for (const { orderId } of due) {
    try { if (await resolveExpressDeadline(orderId, now)) compensated++ }
    catch (error) { failed++; logEvent('error', 'store.express_deadline_failed', { orderId, error }) }
  }
  return { assigned, compensated, failed }
}

export async function expressOrderStatus(reader: Pick<Tx, 'storeExpressSlot'>, orderId: number) {
  const slot = await reader.storeExpressSlot.findUnique({ where: { orderId }, include: { order: { select: { storeWorkStartedAt: true } } } })
  if (!slot?.deadlineAt) return null
  const started = slot.order.storeWorkStartedAt
  return {
    deadline: slot.deadlineAt.toISOString(), surchargeMinor: slot.surchargeMinor.toString(), currency: slot.currency,
    status: slot.compensatedAt ? 'COMPENSATED' as const : started && started <= slot.deadlineAt ? 'STARTED' as const : 'WAITING' as const,
  }
}
