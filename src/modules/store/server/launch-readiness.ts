import { db } from '@/platform/database/prisma'
import { publicProductWhere } from '@/modules/catalog/domain/product-publication'
import { checkoutGatewayOptions } from '@/modules/billing/server/gateways'
import { deliverySchedule } from '@/modules/shipping/server/shipping'
import { normalizeCurrency } from '@/shared/money'

/** Read-only snapshot of the public catalogue and the options ordinary checkout can offer. */
export async function storeLaunchReadiness() {
  const [products, gateways, delivery] = await Promise.allSettled([
    db.product.groupBy({ by: ['currency'], where: publicProductWhere, _count: { _all: true }, orderBy: { currency: 'asc' }, take: 21 }),
    checkoutGatewayOptions(),
    deliverySchedule(),
  ])
  const currencies = new Set(gateways.status === 'fulfilled' ? gateways.value.flatMap(gateway => gateway.acceptedCurrencies) : [])
  const listings = products.status === 'fulfilled' ? products.value : null
  const schedule = delivery.status === 'fulfilled' ? delivery.value : null
  return {
    listings: listings?.slice(0, 20).map(row => {
      const currency = normalizeCurrency(row.currency)
      return { currency, products: row._count._all, gateway: gateways.status === 'fulfilled' ? currencies.has(currency) : null }
    }) ?? null,
    moreCurrencies: !!listings && listings.length > 20,
    delivery: schedule ? {
      enabled: schedule.settings.enabled,
      available: schedule.days.some(day => day.slots.some(slot => slot.available)),
      pickup: schedule.settings.pickup?.enabled === true && !!schedule.settings.pickup.address.trim(),
    } : null,
  }
}
