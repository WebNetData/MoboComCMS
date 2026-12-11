import { preorderIssue, readPurchaseInfo } from '@/modules/store/domain/purchase-info'
import { destinationPauseNotice } from '@/modules/store/server/order-acceptance'
import { unitPrice } from '@/modules/store/server/pricing'

type Variant = NonNullable<Parameters<typeof unitPrice>[1]> & { id: number; active: boolean; stock: number }
type Product = Parameters<typeof unitPrice>[0] & Parameters<typeof destinationPauseNotice>[0] & {
  stock: number
  variants: Variant[]
  purchaseInfo: string
}

/** Project the regular online price of a purchasable option, with the last advertised price as a fallback for sold-out items. */
export function publicProductOffer(product: Product, ordersPaused: boolean, now = new Date()) {
  const { preorder } = readPurchaseInfo(product.purchaseInfo)
  const canOrder = !ordersPaused && product.stock !== 0 && !preorderIssue(preorder, now)
  const choices = product.variants.length ? product.variants.filter(variant => variant.active) : [null]
  let best: { variantId: number | null; available: boolean; preorder: boolean } & ReturnType<typeof unitPrice> | undefined
  for (const variant of choices) {
    const variantId = variant?.id ?? null
    const available = canOrder && variant?.stock !== 0 && !destinationPauseNotice(product, variantId, now.getTime())
    const price = unitPrice(product, variant, false, now)
    if (!best || (available && !best.available) || (available === best.available && price.unitMinor < best.unitMinor)) {
      best = { ...price, variantId, available, preorder: !!preorder }
    }
  }
  return best
}
