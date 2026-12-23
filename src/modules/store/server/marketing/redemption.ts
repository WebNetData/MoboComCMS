import { randomUUID } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { MarketingError, redeemValue } from '@/modules/store/domain/marketing'
import { moveWallet } from '@/modules/wallet/server/wallet'
import { walletAmountIn } from '@/modules/wallet/domain/units'
import { minorToDecimal } from '@/shared/money'
import { getLoyaltySettings } from './core'

const requestPattern = /^(?:[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i
export const atomicRedemptionPrefix = 'redeem-request:'
type ConversionRequest = { requestId?: unknown; pointValueToman?: unknown }

/** Commit the points debit and the matching wallet credit together. */
export async function redeemPoints(
  userId: number,
  pointsInput: unknown,
  request: ConversionRequest = {},
  authorize?: (reader: Prisma.TransactionClient) => Promise<boolean>,
) {
  const { requestId, pointValueToman } = request
  if (requestId !== undefined && (typeof requestId !== 'string' || !requestPattern.test(requestId))) {
    throw new MarketingError('شناسهٔ درخواست تبدیل معتبر نیست')
  }
  if (pointValueToman !== undefined && (typeof pointValueToman !== 'number' || !Number.isSafeInteger(pointValueToman) || pointValueToman <= 0)) {
    throw new MarketingError('نرخ تبدیل امتیاز معتبر نیست')
  }
  const points = Math.floor(Number(pointsInput))
  if (!Number.isSafeInteger(points) || points <= 0 || points > 2_147_483_647) {
    throw new MarketingError('تعداد امتیاز معتبر نیست')
  }
  const key = `${atomicRedemptionPrefix}${userId}:${requestId?.toLowerCase() ?? randomUUID()}`
  for (let attempt = 1; ; attempt++) {
    try {
      return await db.$transaction(async reader => {
        if (authorize && !await authorize(reader)) throw new MarketingError('دسترسی مجاز نیست', 403)
        const previous = await reader.loyaltyEntry.findUnique({ where: { idempotencyKey: key } })
        if (previous) {
          const credit = await reader.walletTx.findUnique({ where: { idempotencyKey: `loyalty:redeem:${previous.id}` } })
          if (previous.userId !== userId || previous.kind !== 'REDEEM' || !credit || credit.userId !== userId ||
            credit.type !== 'LOYALTY' || credit.currency !== 'IRR' || credit.status !== 'DONE' || credit.amountMinor <= 0n ||
            credit.amountMinor % 10n !== 0n || credit.withdrawableDeltaMinor !== 0n || credit.orderId !== null || credit.invoiceId !== null) {
            throw new MarketingError('وضعیت تبدیل قابل تأیید نیست', 409)
          }
          const toman = walletAmountIn(credit.amountMinor, 'IRT')
          if (previous.points !== -points || (pointValueToman !== undefined && BigInt(pointValueToman) * BigInt(points) !== toman)) {
            throw new MarketingError('این شناسه قبلاً برای تبدیل دیگری استفاده شده است', 409)
          }
          return { points, toman: Number(toman), balance: Number(walletAmountIn(credit.balanceAfterMinor, 'IRT')) }
        }

        const settings = await getLoyaltySettings(reader)
        if (!settings.enabled || !settings.pointValueToman) throw new MarketingError('تبدیل امتیاز در حال حاضر فعال نیست', 403)
        if (pointValueToman !== undefined && pointValueToman !== settings.pointValueToman) {
          throw new MarketingError('نرخ تبدیل تغییر کرده است. مبلغ تازه را بررسی کنید.', 409, 'CLUB_RATE_CHANGED')
        }
        if (points < settings.minRedeem) throw new MarketingError(`حداقل ${settings.minRedeem.toLocaleString('fa-IR')} امتیاز قابل تبدیل است`)
        const entry = await reader.loyaltyEntry.create({ data: {
          userId, points: -points, kind: 'REDEEM', note: 'تبدیل به اعتبار کیف پول', idempotencyKey: key,
        } })
        const taken = await reader.loyaltyAccount.updateMany({ where: { userId, balance: { gte: points } }, data: { balance: { decrement: points } } })
        if (taken.count !== 1) throw new MarketingError('امتیاز کافی ندارید', 409)
        const amount = redeemValue(settings, points)
        const credit = await moveWallet({
          userId, amount: minorToDecimal(amount, 'IRT'), currency: 'IRT', type: 'LOYALTY',
          description: `تبدیل ${points.toLocaleString('fa-IR')} امتیاز باشگاه`, idempotencyKey: `loyalty:redeem:${entry.id}`,
        }, reader)
        if (!credit.ok) throw new MarketingError('شارژ کیف پول انجام نشد. امتیازی کسر نشد.', 500)
        return { points, toman: Number(amount), balance: credit.balance }
      })
    } catch (error) {
      const code = (error as { code?: string }).code
      if (code !== 'P2002' && code !== 'P2034') throw error
      if (attempt === 4) throw new MarketingError('نتیجهٔ تبدیل هم‌زمان مشخص نیست. همین درخواست را دوباره بررسی کنید.', 409, 'CLUB_CONVERSION_RETRY')
    }
  }
}
