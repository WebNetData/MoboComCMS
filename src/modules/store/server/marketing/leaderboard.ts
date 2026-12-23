import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { publicHandlesFor } from '@/modules/identity/server/public-handles'
import type { ClubLeaderboard } from '@/modules/store/domain/club-leaderboard'
import { MarketingError, tierFor } from '@/modules/store/domain/marketing'
import { getLoyaltySettings } from './core'

const rankLimit = 20
const pageSize = 50

export async function readClubLeaderboard(userId: number): Promise<ClubLeaderboard> {
  return db.$transaction(async tx => {
    const settings = await getLoyaltySettings(tx)
    const account = await tx.loyaltyAccount.findUnique({ where: { userId }, select: { leaderboardOptIn: true } })
    const entries: ClubLeaderboard['entries'] = []
    const result = { enabled: settings.enabled, optedIn: account?.leaderboardOptIn ?? false, publicProfile: false, entries }
    if (!settings.enabled) return result
    result.publicProfile = (await publicHandlesFor(tx, userId, [userId])).has(userId)

    // Apply visibility before filling ranks. Resume below the last candidate, including when points tie.
    let after: { userId: number; lifetime: number } | undefined
    while (entries.length < rankLimit) {
      const page: { userId: number; lifetime: number }[] = await tx.loyaltyAccount.findMany({
        where: {
          leaderboardOptIn: true,
          lifetime: { gt: 0 },
          OR: after && [
            { lifetime: { lt: after.lifetime } },
            { lifetime: after.lifetime, userId: { gt: after.userId } },
          ],
        },
        select: { userId: true, lifetime: true },
        orderBy: [{ lifetime: 'desc' }, { userId: 'asc' }],
        take: pageSize,
      })
      if (!page.length) break
      const handles = await publicHandlesFor(tx, userId, page.map(row => row.userId))
      for (const row of page) {
        const username = handles.get(row.userId)
        if (!username) continue
        entries.push({ rank: entries.length + 1, username, tier: tierFor(settings, row.lifetime).tier.name, self: row.userId === userId })
        if (entries.length === rankLimit) break
      }
      if (page.length < pageSize) break
      after = page[page.length - 1]
    }
    return result
  }, { isolationLevel: 'Serializable' })
}

export async function setClubLeaderboardConsent(
  userId: number,
  optIn: boolean,
  authorize: (reader: Prisma.TransactionClient) => Promise<boolean>,
) {
  for (let attempt = 1; ; attempt++) {
    try {
      await db.$transaction(async tx => {
        if (!await authorize(tx)) throw new MarketingError('دسترسی مجاز نیست', 403)
        if (!optIn) {
          await tx.loyaltyAccount.updateMany({ where: { userId, leaderboardOptIn: true }, data: { leaderboardOptIn: false } })
          return
        }
        if (!(await getLoyaltySettings(tx)).enabled) throw new MarketingError('باشگاه مشتریان فعال نیست', 403)
        if (!(await publicHandlesFor(tx, userId, [userId])).has(userId)) {
          throw new MarketingError('برای شرکت در رتبه‌بندی، پروفایل عمومی و نام کاربری معتبر لازم است.', 409)
        }
        await tx.loyaltyAccount.upsert({
          where: { userId },
          create: { userId, leaderboardOptIn: true },
          update: { leaderboardOptIn: true },
        })
      }, { isolationLevel: 'Serializable' })
      return { optedIn: optIn }
    } catch (error) {
      const code = (error as { code?: string }).code
      if (code !== 'P2034' && code !== 'P2002') throw error
      if (attempt === 4) throw new MarketingError('وضعیت مشارکت هم‌زمان تغییر کرد. دوباره تلاش کنید.', 409)
    }
  }
}
