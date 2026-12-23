import { logEvent } from '@/platform/observability/logger'
import type { Prisma } from '@prisma/client'
import { readJsonSetting, updateJsonSetting, writeJsonSetting } from '@/modules/settings/server'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { MarketingError, validGiftAmount, normalizeGift, normalizeLoyalty, normalizeRecovery } from '@/modules/store/domain/marketing'

// Store marketing: "let me know when it's back", abandoned cart reminders,
// gift cards and the customer club. The background jobs (runStockAlerts,
// runCartRecovery, runLoyaltyAwards) run every minute from the job scheduler.

export const LOYALTY_KEY = 'store.loyalty.v1'

const RECOVERY_KEY = 'store.cartRecovery.v1'

export const GIFT_KEY = 'store.giftCards.v1'

export const GIFT_CURRENCY = 'IRT'

export const getLoyaltySettings = async (reader?: Pick<Prisma.TransactionClient, 'setting'>) =>
  normalizeLoyalty(await readJsonSetting(LOYALTY_KEY, reader))

export const getRecoverySettings = async () => normalizeRecovery(await readJsonSetting(RECOVERY_KEY))

export const getGiftSettings = async () => normalizeGift(await readJsonSetting(GIFT_KEY))

export async function saveLoyaltySettings(
  input: unknown,
  authorizeCouponChanges?: (tx: Prisma.TransactionClient) => Promise<boolean>,
  expectedTiers?: unknown,
) {
  return updateJsonSetting(LOYALTY_KEY, async (stored, tx) => {
    const previous = normalizeLoyalty(stored)
    const next = normalizeLoyalty(input)
    const { prizes, tiers } = (input as { prizes?: unknown; tiers?: unknown } | null) || {}
    if (tiers === undefined) next.tiers = previous.tiers
    else if (expectedTiers !== undefined && expectedTiers !== JSON.stringify(previous.tiers)) {
      throw new MarketingError('سطح‌های باشگاه تغییر کرده‌اند. تازه‌ترین تنظیمات را باز کنید.', 409, 'CLUB_TIERS_CHANGED')
    }
    if (prizes === undefined) next.prizes = previous.prizes
    else if (!Array.isArray(prizes) || prizes.length !== next.prizes.length) throw new MarketingError('اطلاعات جایزه معتبر نیست')
    const coupons = (rules: typeof previous) => JSON.stringify(rules.prizes.filter(prize => prize.reward))
    if (coupons(previous) !== coupons(next) && !await authorizeCouponChanges?.(tx)) {
      throw new MarketingError('تغییر جوایز تخفیف به دسترسی مدیریت کدهای تخفیف نیاز دارد.', 403)
    }
    // A new gift range must never prevent an emergency pause of the club.
    if (next.enabled && next.prizes.some(prize => !prize.reward)) {
      const gift = normalizeGift(await readJsonSetting(GIFT_KEY, tx))
      for (const prize of next.prizes) if (!prize.reward) validGiftAmount(gift, prize.toman)
    }
    next.since = previous.since || (next.enabled ? new Date().toISOString() : '')
    Object.assign(stored, next)
    return next
  })
}

export async function saveRecoverySettings(input: unknown) { const next = normalizeRecovery(input); await writeJsonSetting(RECOVERY_KEY, next); return next }

export async function saveGiftSettings(input: unknown) { const next = normalizeGift(input); await writeJsonSetting(GIFT_KEY, next); return next }

export const positive = (value: unknown) => { const n = Number(value); return Number.isSafeInteger(n) && n > 0 ? n : 0 }

export const notify = (event: Parameters<typeof createInboxEvent>[0]) => createInboxEvent(event).catch((error) => logEvent('warn', 'store.marketing_notify_failed', { kind: event.kind, error: String(error) }))
