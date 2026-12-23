import { randomBytes } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import type { ClubCouponScope } from './promotions'

export async function issueClubCoupon(tx: Prisma.TransactionClient, entryId: number, scope: ClubCouponScope, toman: number, days: number) {
  const startsAt = new Date()
  const endsAt = new Date(startsAt.getTime() + days * 86_400_000)
  const amountMinor = BigInt(toman)
  return tx.promotion.create({
    data: {
      code: 'CLUB-' + randomBytes(12).toString('hex').toUpperCase(),
      clubPrizeEntryId: entryId, clubScope: scope,
      kind: 'FIXED', amountMinor, minSubtotalMinor: amountMinor, currency: 'IRT',
      maxUses: 1, perUserLimit: 1, startsAt, endsAt,
    },
    select: { code: true },
  })
}

export async function memberClubCoupons(userId: number, availableScope?: ClubCouponScope) {
  const now = new Date()
  const coupons = await db.promotion.findMany({
    where: {
      clubPrizeEntry: { userId, kind: 'PRIZE', points: { lt: 0 } },
      ...(availableScope ? {
        clubScope: availableScope, active: true, startsAt: { lte: now }, endsAt: { gt: now }, reservedCount: 0,
        redemptions: { none: { status: { in: ['RESERVED', 'USED'] } } },
      } : {}),
    },
    orderBy: { id: 'desc' },
    take: 40,
    select: {
      code: true, clubScope: true, amountMinor: true, endsAt: true, active: true,
      clubPrizeEntry: { select: { note: true } },
      redemptions: { where: { status: { in: ['RESERVED', 'USED'] } }, take: 1, select: { status: true } },
    },
  })
  return coupons.flatMap(coupon => {
    if (!coupon.endsAt || (coupon.clubScope !== 'STORE' && coupon.clubScope !== 'MEMBERSHIP')) return []
    const status = coupon.redemptions[0]?.status
    const available = coupon.active && coupon.endsAt > now
    return [{
      name: coupon.clubPrizeEntry?.note || 'کد تخفیف باشگاه',
      code: coupon.code, scope: coupon.clubScope, toman: Number(coupon.amountMinor), endsAt: coupon.endsAt,
      status: status === 'USED' ? 'USED' as const : status === 'RESERVED' ? 'RESERVED' as const : available ? 'AVAILABLE' as const : 'UNAVAILABLE' as const,
    }]
  })
}
