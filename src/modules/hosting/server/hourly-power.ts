import type { HostingService, Prisma } from '@prisma/client'
import { moveWallet } from '@/modules/wallet/server/wallet'
import { legacyNumber, normalizeCurrency } from '@/shared/money'
import { floorHour } from '@/modules/hosting/domain/services'
import { HostingError } from '@/modules/hosting/domain/catalog'

/** Apply the current-hour difference in the same transaction that accepts the power command. */
export async function claimHourlyRunningRate(
  tx: Prisma.TransactionClient,
  service: Pick<HostingService, 'id' | 'userId' | 'currency' | 'priceMinor'>,
  now: Date,
) {
  const hourStart = floorHour(now)
  const usage = await tx.hostingUsageCharge.findUnique({
    where: { serviceId_hourStart: { serviceId: service.id, hourStart } },
  })
  if (!usage || usage.amountMinor >= service.priceMinor) return
  const claimed = await tx.hostingUsageCharge.updateMany({
    where: { id: usage.id, amountMinor: usage.amountMinor },
    data: { amountMinor: service.priceMinor, powerState: 'RUNNING' },
  })
  if (!claimed.count) throw new HostingError('هزینهٔ ساعت هم‌زمان تغییر کرد؛ دوباره تلاش کنید')
  const moved = await moveWallet(
    {
      userId: service.userId,
      currency: service.currency,
      amount: -legacyNumber(service.priceMinor - usage.amountMinor, normalizeCurrency(service.currency)),
      type: 'PURCHASE',
      description: 'تفاوت هزینهٔ ساعت روشن‌شدن سرور',
      idempotencyKey: 'hosting:power-hour:' + service.id + ':' + hourStart.toISOString(),
    },
    tx,
  )
  if (!moved.ok) throw new HostingError('موجودی برای هزینهٔ ساعت روشن‌شدن سرور کافی نیست')
}
