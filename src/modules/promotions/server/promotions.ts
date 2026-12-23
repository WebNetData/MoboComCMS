import type { Prisma, Promotion } from '@prisma/client'
import { discountChannelAllows, type SaleChannel } from '@/modules/promotions/domain/channels'
import { db } from '@/platform/database/prisma'

export const promotionCode = (value: unknown) => String(value || '').trim().toUpperCase()

export type ClubCouponScope = 'STORE' | 'MEMBERSHIP'

export function promotionForMember(code: string, userId: number | null, reader: Pick<Prisma.TransactionClient, 'promotion'> = db) {
  return reader.promotion.findUnique({ where: {
    code,
    AND: [
      { OR: [{ recipientUserId: null }, ...(userId === null ? [] : [{ recipientUserId: userId }])] },
      { OR: [{ clubPrizeEntryId: null }, ...(userId === null ? [] : [{ clubPrizeEntry: { userId, kind: 'PRIZE', points: { lt: 0 } } }])] },
    ],
  } })
}

const promotionAllowsUser = (promotion: { recipientUserId?: number | null }, userId?: number | null) =>
  promotion.recipientUserId == null || promotion.recipientUserId === userId

export function promotionDiscount(promotion: { recipientUserId?: number | null; salesChannel?: string; active: boolean; kind: string; percentBps: number; amountMinor: bigint; currency: string; planId: number | null; membershipPlanId?: number | null; minSubtotalMinor: bigint; maxUses: number; reservedCount: number; startsAt: Date | null; endsAt: Date | null; clubScope?: string | null }, item: { userId?: number | null; channel?: SaleChannel; planId: number | null; amountMinor: bigint; currency: string; membershipPlanId?: number | null; clubScope?: ClubCouponScope }, now = new Date()) {
  if (!promotionAllowsUser(promotion, item.userId)) return { ok: false as const, code: 'PROMOTION_SCOPE' }
  if (!discountChannelAllows(promotion.salesChannel, item.channel || 'ONLINE')) return { ok: false as const, code: 'PROMOTION_CHANNEL' }
  if (!promotion.active || promotion.startsAt && promotion.startsAt > now || promotion.endsAt && promotion.endsAt <= now) return { ok: false as const, code: 'PROMOTION_INACTIVE' }
  if (promotion.clubScope && promotion.clubScope !== item.clubScope) return { ok: false as const, code: 'PROMOTION_SCOPE' }
  if (promotion.planId && promotion.planId !== item.planId) return { ok: false as const, code: 'PROMOTION_SCOPE' }
  if (promotion.membershipPlanId && promotion.membershipPlanId !== item.membershipPlanId) return { ok: false as const, code: 'PROMOTION_SCOPE' }
  if (promotion.currency !== item.currency || item.amountMinor < promotion.minSubtotalMinor) return { ok: false as const, code: 'PROMOTION_MINIMUM' }
  if (promotion.maxUses > 0 && promotion.reservedCount >= promotion.maxUses) return { ok: false as const, code: 'PROMOTION_EXHAUSTED' }
  const raw = promotion.kind === 'PERCENT' ? (item.amountMinor * BigInt(promotion.percentBps)) / 10_000n : promotion.amountMinor
  const discountMinor = raw > item.amountMinor ? item.amountMinor : raw
  if (discountMinor <= 0n) return { ok: false as const, code: 'PROMOTION_INVALID' }
  return { ok: true as const, discountMinor }
}

/** The reservation uses the same promotion that priced the order. */
export async function claimPromotion(tx: Prisma.TransactionClient, promotion: Promotion, userId: number, now = new Date()) {
  if (!promotionAllowsUser(promotion, userId)) return false
  if (promotion.maxUses > 0 && promotion.reservedCount >= promotion.maxUses) return false
  const result = await tx.promotion.updateMany({
    where: {
      id: promotion.id, active: true, recipientUserId: promotion.recipientUserId,
      updatedAt: promotion.updatedAt, reservedCount: promotion.reservedCount,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
      ],
    },
    data: { reservedCount: { increment: 1 } },
  })
  return result.count === 1
}

export async function releasePromotionForOrder(orderId: number) {
  return db.$transaction(async tx => {
    const row = await tx.promotionRedemption.findUnique({ where: { orderId } })
    if (!row) return false
    const changed = await tx.promotionRedemption.updateMany({ where: { id: row.id, status: 'RESERVED' }, data: { status: 'RELEASED' } })
    if (changed.count) await tx.promotion.update({ where: { id: row.promotionId }, data: { reservedCount: { decrement: 1 } } })
    return changed.count > 0
  })
}

/** Release reserved uses only after an order reaches a terminal non-paid state. */
export async function releaseTerminalPromotionReservations(limit = 100) {
  const reservations = await db.promotionRedemption.findMany({ where: { status: 'RESERVED', order: { status: { in: ['FAILED', 'CANCELLED', 'EXPIRED'] } } }, select: { orderId: true }, orderBy: { id: 'asc' }, take: Math.max(1, Math.min(500, limit)) })
  let released = 0
  for (const row of reservations) if (await releasePromotionForOrder(row.orderId)) released++
  return released
}
