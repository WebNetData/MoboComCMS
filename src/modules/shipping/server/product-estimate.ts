import { db } from '@/platform/database/prisma'
import { publicProductWhere } from '@/modules/catalog/domain/product-publication'
import { getStoreSettings } from '@/modules/store/server/catalog'
import { preorderIssue, readPurchaseInfo } from '@/modules/store/domain/purchase-info'
import { unitPrice } from '@/modules/store/server/pricing'
import { PROVINCES, ShippingError, shippingFeeMinor } from '@/modules/shipping/domain/shipping'
import { quoteOptions } from '@/modules/shipping/server/carriers'
import { getDeliverySettings } from '@/modules/shipping/server/shipping'
import { minorToNumber } from '@/shared/money'

export async function estimateProductDelivery(input: { id: number; variantId: number | null; province: string; city: string }) {
  const { id, variantId, province, city } = input
  if (!id || !PROVINCES.some(name => name === province) || !city || city.length > 60 || /[\u0000-\u001f\u007f]/.test(city)) {
    throw new ShippingError('کالا، استان یا شهر معتبر نیست', 400)
  }
  const [product, store] = await Promise.all([
    db.product.findFirst({
      where: { id, ...publicProductWhere, access: 'PUBLIC', kind: 'PHYSICAL', sellerId: null, pricingMode: 'FIXED', openAmount: false },
      include: { variants: { where: { id: variantId ?? -1, active: true } }, _count: { select: { variants: true } } },
    }),
    getStoreSettings(),
  ])
  if (!product) throw new ShippingError('کالا برای این برآورد در دسترس نیست', 404)
  const variant = product.variants[0] ?? null
  const { preorder } = readPurchaseInfo(product.purchaseInfo)
  if (store.ordersPaused || product.stock === 0 || variant?.stock === 0 || !!variantId !== !!variant || !!product._count.variants !== !!variant || preorderIssue(preorder, new Date())) {
    throw new ShippingError('این گزینه فعلاً قابل سفارش نیست', 409)
  }
  const price = unitPrice(product, variant, false)
  const quote = await quoteOptions({ lines: [{ productId: id, quantity: 1 }], dest: { province, city }, itemMinor: price.unitMinor, currency: price.currency })
  const delivery = quote.enabled ? null : await getDeliverySettings()
  const options = quote.options.flatMap(option => option.ok ? [{
    id: option.carrierId, name: option.name, fee: option.fee, eta: option.eta,
    collect: !!option.collect, scheduled: option.scheduled,
  }] : [])
  return {
    currency: price.currency,
    preorder: !!preorder,
    options: delivery ? [{
      id: 'store', name: 'ارسال فروشگاه', fee: minorToNumber(shippingFeeMinor(delivery, price.currency, price.unitMinor), price.currency),
      eta: '', collect: false, scheduled: delivery.enabled,
    }] : options,
  }
}
