import { db } from '@/platform/database/prisma'
import { publicProductWhere } from '@/modules/catalog/domain/product-publication'
import { unitPrice } from '@/modules/store/server/pricing'
import { minorToNumber } from '@/shared/money'
import { parseGeoPoint } from '@/modules/shipping/domain/delivery-areas'
import { PROVINCES, ShippingError } from '@/modules/shipping/domain/shipping'
import { quoteOptions } from '@/modules/shipping/server/carriers'
import { latinDigits } from '@/shared/text/digits'
import { containsLiteral } from '@/shared/text/search'

const eligible = { ...publicProductWhere, kind: 'PHYSICAL', sellerId: null, pricingMode: 'FIXED', openAmount: false, access: 'PUBLIC' } as const
const idOf = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2147483647 ? value : null
const cityOf = (value: unknown) => typeof value === 'string' ? value.trim() : ''

export async function simulatorProducts(query: string) {
  const search = query.trim()
  if (search.length > 100) throw new ShippingError('عبارت جست‌وجو بیش از حد طولانی است', 400)
  const digits = latinDigits(search).replace(/^#/, '')
  const id = /^\d+$/.test(digits) ? idOf(Number(digits)) : null
  const match = id ? { id } : search ? { name: { contains: containsLiteral(search), mode: 'insensitive' as const } } : {}
  return db.product.findMany({
    where: { ...eligible, ...match },
    select: { id: true, name: true, variants: { where: { active: true }, orderBy: { id: 'asc' }, select: { id: true, name: true }, take: 100 } },
    orderBy: [{ name: 'asc' }, { id: 'asc' }], take: 25,
  })
}

export async function simulateShippingPurchase(raw: Record<string, unknown>) {
  const province = cityOf(raw.province)
  const city = cityOf(raw.city)
  const geo = raw.geo == null ? null : parseGeoPoint(raw.geo)
  if (!PROVINCES.some(name => name === province) || !city || city.length > 60 || (raw.geo != null && !geo)) {
    throw new ShippingError('استان، شهر یا مختصات مقصد معتبر نیست', 400)
  }
  if (!Array.isArray(raw.lines) || !raw.lines.length || raw.lines.length > 12) {
    throw new ShippingError('بین یک تا دوازده ردیف کالا انتخاب کنید', 400)
  }
  const requests = raw.lines.map(row => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new ShippingError('ردیف کالا معتبر نیست', 400)
    const productId = idOf(row.productId), variantId = row.variantId == null ? null : idOf(row.variantId)
    const quantity = idOf(row.quantity)
    if (!productId || !quantity || quantity > 100 || (row.variantId != null && !variantId)) throw new ShippingError('شناسهٔ کالا، طرح یا تعداد معتبر نیست', 400)
    return { productId, variantId, quantity }
  })
  const products = await db.product.findMany({
    where: { ...eligible, id: { in: requests.map(line => line.productId) } },
    include: { variants: { where: { active: true }, take: 100 } },
  })
  let currency: string | null = null
  let subtotal = 0n
  const lines = requests.map(row => {
    const product = products.find(item => item.id === row.productId)
    if (!product) throw new ShippingError('یکی از کالاها برای این محاسبه در دسترس نیست', 404)
    const variant = product.variants.find(item => item.id === row.variantId) ?? null
    if ((row.variantId || product.variants.length) && !variant) throw new ShippingError('طرح معتبر همین کالا را انتخاب کنید', 400)
    const price = unitPrice(product, variant, false)
    if (currency && price.currency !== currency) throw new ShippingError('واحد پول همهٔ کالاها باید یکسان باشد', 400)
    currency = price.currency
    const total = price.unitMinor * BigInt(row.quantity)
    subtotal += total
    return { ...row, name: product.name, variantName: variant?.name ?? '', unitMinor: price.unitMinor.toString(), totalMinor: total.toString() }
  })
  const unit = currency ?? 'IRT'
  const quote = await quoteOptions({ lines, dest: { province, city, ...geo }, itemMinor: subtotal, currency: unit })
  return {
    enabled: quote.enabled, weightGrams: quote.weightGrams, lines, currency: unit,
    subtotal: minorToNumber(subtotal, unit),
    options: quote.options.map(item => {
      if (!item.ok) return item
      const { feeMinor, ...carrier } = item
      return { ...carrier, total: minorToNumber(subtotal + feeMinor, unit) }
    }),
  }
}
