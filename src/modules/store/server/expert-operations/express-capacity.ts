import type { Prisma } from '@prisma/client'
import { readJsonSetting } from '@/modules/settings/server'
import { normalizeExpertOperationsPolicy, parseExpertJson, parseExpertProductIds } from '@/modules/store/domain/expert-operations'
import { expressHoldUntil, expressTerms, type ExpressTerms } from '@/modules/store/domain/express-service'
import { StoreError } from '@/modules/store/domain/store'
import { expertWorkload, staffHasOrderAccess } from './capacity'

type Tx = Prisma.TransactionClient

/**
 * Claims one slot under the expert profile row lock shared by staff
 * assignment. The enclosing Checkout transaction owns the pending order.
 */
export async function holdExpressSlot(tx: Tx, input: { orderId: number; productId: number; expertId: number; terms: ExpressTerms; currency: string }) {
  const { orderId, expertId, productId, currency } = input
  await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`
  const order = await tx.order.findFirst({
    where: { id: orderId, productId, currency, status: 'PENDING', saleSource: 'ONLINE', assigneeId: null,
      OR: [{ invoice: null }, { invoice: { status: { in: ['DRAFT', 'UNPAID'] } } }],
    },
    select: { expressSlot: true, lines: { select: { kind: true, sellerId: true, productId: true, quantity: true, deliveryMode: true } } },
  })
  const [line] = order?.lines ?? []
  if (!order || order.lines.length !== 1 || line.kind !== 'VIRTUAL' || line.sellerId !== null ||
    line.quantity !== 1 || line.productId !== productId || line.deliveryMode !== 'MANUAL') {
    throw new StoreError('سرویس فوری برای این سفارش در دسترس نیست', 409, 'EXPRESS_UNAVAILABLE')
  }
  const terms = expressTerms(input.terms)
  const termsSnapshot = JSON.stringify(terms)
  if (order.expressSlot) {
    if (order.expressSlot.expertId !== expertId || order.expressSlot.terms !== termsSnapshot || order.expressSlot.holdUntil <= new Date()) {
      throw new StoreError('شرایط رزرو سرویس فوری تغییر کرده است', 409, 'EXPRESS_HOLD_CHANGED')
    }
    return order.expressSlot
  }

  await tx.$queryRaw`SELECT "userId" FROM "StoreExpertProfile" WHERE "userId" = ${expertId} FOR UPDATE`
  const [profile, rawPolicy] = await Promise.all([
    tx.storeExpertProfile.findUnique({ where: { userId: expertId }, include: { user: { include: { roleRef: { select: { permissions: true } } } } } }),
    readJsonSetting('store.expert-operations.v1', tx),
  ])
  const now = new Date()
  const productScope = parseExpertProductIds(profile?.productIds)
  const firstStep = normalizeExpertOperationsPolicy(rawPolicy).templates.find(row => row.productId === productId)?.steps[0]
  const holdUntil = profile?.presence === 'AVAILABLE' && profile.availableUntil ? expressHoldUntil(now, profile.availableUntil) : null
  if (!profile || !holdUntil || !staffHasOrderAccess(profile.user) || !firstStep ||
    !parseExpertJson(profile.skills).includes(firstStep.skill) || (productScope.length && !productScope.includes(productId))) {
    throw new StoreError('کارشناس واجد شرایط برای سرویس فوری در دسترس نیست', 409, 'EXPRESS_UNAVAILABLE')
  }
  if (await expertWorkload(tx, expertId, now) >= profile.capacity) throw new StoreError('ظرفیت سرویس فوری تکمیل است', 409, 'EXPRESS_CAPACITY')
  return tx.storeExpressSlot.create({
    data: { orderId, expertId, createdAt: now, holdUntil, currency, terms: termsSnapshot, surchargeMinor: BigInt(terms.surchargeMinor) },
  })
}
