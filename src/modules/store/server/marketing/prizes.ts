import { recordMilestone } from '@/modules/automation/server/milestones'
import { isModuleEnabled } from '@/extensions/server/modules'
import { issueClubCoupon, memberClubCoupons } from '@/modules/promotions/server/club-coupons'
import type { ClubCouponScope } from '@/modules/promotions/server/promotions'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { readJsonSetting } from '@/modules/settings/server'
import {
  giftAmountAllowed,
  MarketingError,
  normalizeGift,
  normalizeLoyalty,
  validGiftAmount,
  type ClubPrize,
} from '@/modules/store/domain/marketing'
import { getLoyaltySettings, GIFT_KEY, LOYALTY_KEY } from './core'
import { issueClubCard } from './gift-cards'
import { countEligibleClubPurchases } from './missions'

const prefix = (id: string) => 'prize:' + id + ':'
const purchases = (tx: Prisma.TransactionClient, userId: number) =>
  tx.loyaltyEntry.count({
    where: { userId, kind: 'EARN_ORDER', points: { gt: 0 }, orderId: { not: null } },
  })

export async function prizeShelf(userId: number, prizes: ClubPrize[]) {
  const couponTarget = Math.max(0, ...prizes.filter(prize => prize.reward).map(prize => prize.purchases))
  const [earned, couponEarned, claimed, config, ...counts] = await Promise.all([
    purchases(db, userId),
    countEligibleClubPurchases(db, userId, couponTarget),
    db.loyaltyEntry.findMany({
      where: { userId, kind: 'PRIZE', idempotencyKey: { in: prizes.map((p) => prefix(p.id) + userId) } },
      select: { idempotencyKey: true },
    }),
    // Use the same current limits as claimPrize, including after a settings change on another process.
    readJsonSetting(GIFT_KEY, db),
    ...prizes.map((p) =>
      db.loyaltyEntry.count({ where: { kind: 'PRIZE', idempotencyKey: { startsWith: prefix(p.id) } } }),
    ),
  ] as const)
  const gift = normalizeGift(config)
  return prizes
    .map((p, i) => ({
      ...p,
      days: p.reward ? p.validityDays : gift.validityDays,
      earned: p.reward ? couponEarned : earned,
      remaining: Math.max(0, p.stock - counts[i]),
      claimed: claimed.some((c) => c.idempotencyKey === prefix(p.id) + userId),
    }))
    .filter((p) => p.claimed || p.reward || giftAmountAllowed(gift, p.toman))
}

/** Private checkout projection. Redemption and promotion eligibility are checked again on their writes. */
export async function checkoutClubRewards(userId: number, scope: ClubCouponScope) {
  const [settings, account, coupons] = await Promise.all([
    getLoyaltySettings(db),
    db.loyaltyAccount.findUnique({ where: { userId }, select: { balance: true } }),
    memberClubCoupons(userId, scope),
  ])
  const balance = account?.balance ?? 0
  const configured = settings.enabled ? settings.prizes.filter(prize => prize.reward === scope && prize.points <= balance) : []
  const shelf = configured.length ? await prizeShelf(userId, configured) : []
  const prizes = shelf.filter(prize => !prize.claimed && prize.remaining > 0 && prize.earned >= prize.purchases)
    .map(({ id, name, points, toman, days, reward }) => ({ id, name, points, toman, days, reward }))
  return { memberId: userId, balance, coupons, prizes }
}

export async function claimPrize(
  userId: number,
  input: { id?: unknown; points?: unknown; toman?: unknown; days?: unknown; reward?: unknown },
  authorize?: (tx: Prisma.TransactionClient) => Promise<boolean>,
) {
  return db.$transaction(async (tx) => {
    // Serialize stock checks across all processes and concurrent catalog edits.
    await tx.$queryRaw`SELECT key FROM "Setting" WHERE key IN (${LOYALTY_KEY}, ${GIFT_KEY}) ORDER BY key FOR UPDATE`
    const club = normalizeLoyalty(await readJsonSetting(LOYALTY_KEY, tx))
    const gift = normalizeGift(await readJsonSetting(GIFT_KEY, tx))
    const p = club.prizes.find((row) => row.id === input.id)
    const days = p?.reward ? p.validityDays : gift.validityDays
    if (!club.enabled || !p || p.points !== input.points || p.toman !== input.toman || input.days !== days || p.reward !== input.reward)
      throw new MarketingError('شرایط جایزه تغییر کرده است. صفحه را تازه کنید.', 409)
    if (authorize && !await authorize(tx)) throw new MarketingError('دسترسی مجاز نیست', 403)
    if (p.reward === 'MEMBERSHIP' && !await isModuleEnabled('membership', tx)) throw new MarketingError('فروش اشتراک ویژه در حال حاضر فعال نیست', 403)
    if (!p.reward) validGiftAmount(gift, p.toman)
    const key = prefix(p.id) + userId
    if (await tx.loyaltyEntry.findUnique({ where: { idempotencyKey: key } })) return { issued: false }
    const earned = p.reward ? await countEligibleClubPurchases(tx, userId, p.purchases) : await purchases(tx, userId)
    if (earned < p.purchases) throw new MarketingError('تعداد خریدهای امتیازدار کافی نیست')
    const taken = await tx.loyaltyEntry.count({
      where: { kind: 'PRIZE', idempotencyKey: { startsWith: prefix(p.id) } },
    })
    if (taken >= p.stock) throw new MarketingError('موجودی این جایزه تمام شده است', 409)
    const debit = await tx.loyaltyAccount.updateMany({
      where: { userId, balance: { gte: p.points } },
      data: { balance: { decrement: p.points } },
    })
    if (debit.count !== 1) throw new MarketingError('امتیاز کافی نیست')
    const entry = await tx.loyaltyEntry.create({
      data: { userId, points: -p.points, kind: 'PRIZE', note: p.name, idempotencyKey: key },
    })
    const coupon = p.reward ? await issueClubCoupon(tx, entry.id, p.reward, p.toman, days) : null
    if (!coupon) await issueClubCard(tx, userId, key, p.toman, days, p.name)
    await recordMilestone(tx, { name: 'club.prize', id: entry.id, facts: { points: p.points } })
    return coupon ? { issued: true, coupon: coupon.code } : { issued: true }
  })
}
