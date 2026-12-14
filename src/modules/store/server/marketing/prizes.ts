import { recordMilestone } from '@/modules/automation/server/milestones'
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
import { GIFT_KEY, LOYALTY_KEY } from './core'
import { issueClubCard } from './gift-cards'

const prefix = (id: string) => 'prize:' + id + ':'
const purchases = (tx: Prisma.TransactionClient, userId: number) =>
  tx.loyaltyEntry.count({
    where: { userId, kind: 'EARN_ORDER', points: { gt: 0 }, orderId: { not: null } },
  })

export async function prizeShelf(userId: number, prizes: ClubPrize[]) {
  const [earned, claimed, config, ...counts] = await Promise.all([
    purchases(db, userId),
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
      days: gift.validityDays,
      earned,
      remaining: Math.max(0, p.stock - counts[i]),
      claimed: claimed.some((c) => c.idempotencyKey === prefix(p.id) + userId),
    }))
    .filter((p) => p.claimed || giftAmountAllowed(gift, p.toman))
}

export async function claimPrize(
  userId: number,
  input: { id?: unknown; points?: unknown; toman?: unknown; days?: unknown },
) {
  return db.$transaction(async (tx) => {
    // Serialize stock checks across all processes and concurrent catalog edits.
    await tx.$queryRaw`SELECT key FROM "Setting" WHERE key IN (${LOYALTY_KEY}, ${GIFT_KEY}) ORDER BY key FOR UPDATE`
    const club = normalizeLoyalty(await readJsonSetting(LOYALTY_KEY, tx))
    const gift = normalizeGift(await readJsonSetting(GIFT_KEY, tx))
    const p = club.prizes.find((row) => row.id === input.id)
    if (!club.enabled || !p || p.points !== input.points || p.toman !== input.toman || input.days !== gift.validityDays)
      throw new MarketingError('شرایط جایزه تغییر کرده است. صفحه را تازه کنید.', 409)
    validGiftAmount(gift, p.toman)
    const key = prefix(p.id) + userId
    if (await tx.loyaltyEntry.findUnique({ where: { idempotencyKey: key } })) return { issued: false }
    if ((await purchases(tx, userId)) < p.purchases) throw new MarketingError('تعداد خریدهای امتیازدار کافی نیست')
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
    await issueClubCard(tx, userId, key, p.toman, gift.validityDays, p.name)
    await recordMilestone(tx, { name: 'club.prize', id: entry.id, facts: { points: p.points } })
    return { issued: true }
  })
}
