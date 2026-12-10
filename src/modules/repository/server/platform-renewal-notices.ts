import type { Prisma } from '@prisma/client'
import { moduleGuard } from '@/extensions/server/modules'
import { globalAuthenticationDenied } from '@/modules/identity/server/authentication-restrictions'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { db } from '@/platform/database/prisma'
import { PLATFORM_PRODUCT_SLUG } from '../domain/platform-plan'

const DAY = 86_400_000
const BATCH_SIZE = 50
const CURSOR = 'repository.platform-renewal-notices.cursor.v1'

export function runPlatformRenewalNotices(now = new Date()) {
  return db.$transaction(async tx => {
    if (await moduleGuard('repository', tx)) return { checked: 0, deliveredOrExisting: 0 }
    const stored = await tx.setting.findUnique({ where: { key: CURSOR } })
    const parsedCursor = Number(stored?.value ?? 0)
    const cursor = Number.isSafeInteger(parsedCursor) && parsedCursor > 0 && parsedCursor <= 2147483647 ? parsedCursor : 0
    const paid = { operation: 'BUY', currency: 'IRT', priceMinor: { gt: 0n } }
    const where: Prisma.RepoLicenseWhereInput = {
      product: { slug: PLATFORM_PRODUCT_SLUG, kind: 'PLATFORM' },
      status: 'ACTIVE', siteLimit: 1, subscriptionMonths: { in: [1, 12] },
      OR: [
        { entitlementUntil: { gt: new Date(now.getTime() + 6 * DAY), lte: new Date(now.getTime() + 7 * DAY) } },
        { entitlementUntil: { gt: new Date(now.getTime() - DAY), lte: now } },
      ],
      platformPurchases: { some: { ...paid, user: { status: 'ACTIVE', erasedAt: null, subscriptionAlerts: true } } },
    }
    const batch = await tx.repoLicense.findMany({
      where: { ...where, id: { gt: cursor } },
      orderBy: { id: 'asc' }, take: BATCH_SIZE,
      select: {
        id: true, userId: true, entitlementUntil: true,
        platformPurchases: { where: paid, take: 2, select: { userId: true } },
      },
    })
    let deliveredOrExisting = 0
    for (const license of batch) {
      const { id, userId, entitlementUntil, platformPurchases } = license
      if (!userId || !entitlementUntil || platformPurchases.length !== 1 || platformPurchases[0].userId !== userId ||
          await globalAuthenticationDenied(userId, now, tx)) continue
      const expired = entitlementUntil <= now
      const cutoff = entitlementUntil.toISOString()
      await createInboxEvent({
        userId, kind: expired ? 'REPOSITORY_PLATFORM_EXPIRED' : 'REPOSITORY_PLATFORM_EXPIRING',
        dedupeKey: `repository:platform:${id}:${expired ? 'expired' : 'expiring'}:${cutoff}`,
        titleFa: expired ? 'اشتراک پایهٔ موبوکام منقضی شد' : 'اشتراک پایهٔ موبوکام رو به پایان است',
        titleEn: expired ? 'Your MoboCom subscription expired' : 'Your MoboCom subscription will expire soon',
        bodyFa: 'وضعیت فعلی و گزینه‌های تمدید را در لایسنس‌های من ببینید.',
        bodyEn: 'Review the current status and renewal options in My licences.',
        href: '/dashboard/licenses', channels: [],
      }, tx)
      deliveredOrExisting++
    }
    const next = String(batch.length === BATCH_SIZE ? batch[BATCH_SIZE - 1].id : 0)
    if (next !== String(cursor)) {
      await tx.setting.upsert({ where: { key: CURSOR }, create: { key: CURSOR, value: next }, update: { value: next } })
    }
    return { checked: batch.length, deliveredOrExisting }
  }, { isolationLevel: 'Serializable', timeout: 30000 })
}
