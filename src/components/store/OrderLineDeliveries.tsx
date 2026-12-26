import type { TranslationLocale } from '@/i18n/publication-languages'
import { checkoutCopy } from '@/modules/checkout/server/checkout-copy'
import { orderLineDeliveryCopy } from '@/modules/store/domain/order-line-delivery-copy'
import OrderLineDeliveriesClient, { type OrderLineSummary } from './OrderLineDeliveriesClient'

export default async function OrderLineDeliveries({ orderId, lines, locale = 'fa' }: {
  orderId: number
  lines: OrderLineSummary[]
  locale?: 'fa' | TranslationLocale
}) {
  return <OrderLineDeliveriesClient orderId={orderId} lines={lines} locale={locale}
    copy={orderLineDeliveryCopy(locale)} termsCopy={await checkoutCopy(locale)} />
}
