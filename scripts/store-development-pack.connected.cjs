const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /^\/mobocom_pay_test_[a-f0-9]{12}$/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  '@/extensions/server/modules': { isModuleEnabled: async () => true, moduleGuard: async () => null },
  '@/modules/account/server/item-audience': { audienceClause: async () => ({ audienceGroups: '' }), userOpensAudience: async raw => !raw },
  '@/modules/sms/server/sms': { notifyAdmins: async () => {} },
  '@/modules/identity/server/access': { requireUser: async () => null },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  react: { ...require('react'), cache: fn => fn },
})
const { executeCheckout, previewStoreCheckout } = load('src/modules/checkout/server/checkout.ts')
const { customerDeliveryChanges, previewDeliveryChange, requestDeliveryChange, rescheduleOrderDelivery } = load('src/modules/store/server/delivery-changes.ts')
const { listStoreDeliveryAttention } = load('src/modules/fulfillment/server/store-attention.ts')
const { createReturnRequest, customerReturnInfo } = load('src/modules/store/server/returns.ts')
const { runStockAlerts } = load('src/modules/store/server/marketing/back-in-stock.ts')
const { shopListing } = load('src/modules/store/server/catalog.ts')
const { parseShopQuery } = load('src/modules/store/domain/store.ts')
const { addProductBundle } = load('src/modules/store/server/bundles.ts')
const { cartView, cartCheckoutLines } = load('src/modules/store/server/cart.ts')
const { bundleDiscount } = load('src/modules/store/server/bundle-discount.ts')
const { planStockPurchases } = load('src/modules/catalog/server/supply-planning.ts')
const { orderContributionReport } = load('src/modules/store/server/order-contribution.ts')
const { readCatalogQuality } = load('src/modules/catalog/server/quality.ts')
const { recordStoreProductStages } = load('src/modules/analytics/server/store-funnel-collection.ts')
const { storeFunnelReport } = load('src/modules/analytics/server/store-funnel-report.ts')
const { deliverySchedule } = load('src/modules/shipping/server/shipping.ts')
const stamp = 'pack-' + randomUUID()
const set = (key, value) => db.setting.upsert({ where: { key }, create: { key, value: JSON.stringify(value) }, update: { value: JSON.stringify(value) } })
const user = key => db.user.create({ data: { email: `${stamp}-${key}@example.invalid`, passwordHash: 'synthetic-only', smsAlerts: false, emailAlerts: false } })
const address = (userId, suffix) => db.userAddress.create({ data: { userId, title: suffix, recipient: 'Fixture Buyer', mobile: '09123456789', province: 'تهران', city: 'تهران', address: 'نشانی مصنوعی آزمایشگاه ' + suffix, postalCode: '1345678901' } })
const mobile = new Headers({ 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' })

async function main() {
  await set('storeEnabled', true)
  await set('store.merchandising.v1', { showProductBundles: true, lowStockDefault: 4 })
  await set('store.delivery.v1', { enabled: false })
  await set('shipping.carriers.v1', { enabled: false })
  const [buyer, next, other] = await Promise.all([user('buyer'), user('next'), user('other')])
  const [old, target, foreign] = await Promise.all([address(buyer.id, 'اول'), address(buyer.id, 'دوم'), address(other.id, 'سوم')])
  await db.walletAccount.create({ data: { userId: buyer.id, balanceMinor: 100000n, currency: 'IRR' } })
  const base = { active: true, approval: 'APPROVED', kind: 'PHYSICAL', currency: 'IRT', stock: 5, priceMinor: 1000n, price: 1000 }
  const product = await db.product.create({ data: { ...base, name: stamp, slug: stamp, variants: { create: [
    { name: 'Active variant', sku: stamp + '-a', priceMinor: 1000n, stock: 3 },
    { name: 'Alt variant', sku: stamp + '-b', priceMinor: 1200n, stock: 1 },
  ] } }, include: { variants: { orderBy: { id: 'asc' } } } })
  const [mainVariant, alt] = product.variants
  const accessory = await db.product.create({ data: { ...base, name: stamp + '-cover', slug: stamp + '-cover', priceMinor: 400n, price: 400 } })
  await db.productDeviceCompatibility.createMany({ data: [
    { productId: product.id, deviceModel: 'Model ۱۲', normalizedModel: 'model 12', status: 'COMPATIBLE' },
    { productId: accessory.id, deviceModel: 'Model 12', normalizedModel: 'model 12', status: 'CONDITIONAL' },
  ] })
  const compatible = await shopListing(parseShopQuery({ kind: 'physical', model: 'MODEL ۱۲' }))
  assert.deepEqual(compatible.products.map(row => row.id), [product.id])
  const checks = await readCatalogQuality()
  assert.ok(checks.rows.find(row => row.id === product.id).issues.includes('variantPhoto'))
  assert.ok(checks.rows.find(row => row.id === product.id).issues.includes('feed'))

  const bundle = await db.productBundle.create({ data: {
    name: 'Test bundle', productId: product.id, active: true, discountBps: 1000,
    components: { create: [{ productId: product.id, variantKey: mainVariant.id, selectable: true }, { productId: accessory.id }] },
  }, include: { components: { orderBy: { id: 'asc' } } } })
  await addProductBundle({ userId: buyer.id, token: null }, bundle.id, { [bundle.components[0].id]: alt.id })
  const cart = await cartView({ userId: buyer.id, token: null })
  assert.equal(cart.lines[0].variantId, alt.id)
  assert.deepEqual([cart.itemsTotal, cart.bundleOffer.discount, cart.total], [1600, 160, 1440])
  const { lines } = await cartCheckoutLines({ userId: buyer.id, token: null }, true)
  const command = { userId: buyer.id, email: buyer.email, siteUrl: 'http://localhost', lines, addressId: old.id, idempotencyKey: stamp, payWith: 'wallet' }
  const review = await previewStoreCheckout(command)
  assert.equal(review.ok, true, JSON.stringify(review))
  assert.equal(review.data.discount, 160)
  assert.equal(review.data.total, 1440)
  await db.productBundle.update({ where: { id: bundle.id }, data: { discountBps: 1500 } })
  const ordersBeforeStaleReview = await db.order.count()
  const stale = await executeCheckout({ ...command, expectedReview: review.data.fingerprint })
  assert.equal(stale.code, 'REVIEW_CHANGED')
  assert.equal(await db.order.count(), ordersBeforeStaleReview)
  assert.equal(await db.order.count({ where: { userId: buyer.id } }), 0)
  await db.productBundle.update({ where: { id: bundle.id }, data: { discountBps: 1000 } })
  const invalid = await bundleDiscount([{ productId: product.id, variantId: alt.id, kind: 'PHYSICAL', quantity: 2, totalMinor: 2400n },
    { productId: accessory.id, variantId: null, kind: 'PHYSICAL', quantity: 1, totalMinor: 400n }])
  assert.equal(invalid, null)

  const order = await db.order.create({ data: {
    userId: buyer.id, productId: product.id, status: 'PAID', totalAmount: 1200, totalMinor: 1200n, currency: 'IRT',
    invoice: { create: { userId: buyer.id, kind: 'BILLING', number: stamp, status: 'PAID', paidAt: new Date(), total: 1200, totalMinor: 1200n, currency: 'IRT', discountMinor: 50n, walletAppliedMinor: 1200n } },
    lines: { create: { productId: product.id, variantId: alt.id, name: product.name, kind: 'PHYSICAL', quantity: 1, totalMinor: 1200n, unitPriceMinor: 1200n, unitCostMinor: 500n, currency: 'IRT' } },
    productDelivery: { create: { status: 'PACKED', address: '' } },
  } })
  await assert.rejects(previewDeliveryChange(order.id, buyer.id, foreign.id), { code: 'ADDRESS_NOT_FOUND' })
  const fee = await previewDeliveryChange(order.id, buyer.id, target.id)
  assert.deepEqual([fee.fromFeeMinor, fee.newFeeMinor], ['0', '0'])
  const changed = await requestDeliveryChange({ orderId: order.id, userId: buyer.id, addressId: target.id, preview: fee })
  assert.equal(changed.status, 'APPROVED')
  await assert.rejects(requestDeliveryChange({ orderId: order.id, userId: buyer.id, addressId: target.id, preview: fee }), { code: 'STALE_QUOTE' })

  await set('store.delivery.v1', { enabled: true, daysAhead: 7 })
  const days = (await deliverySchedule()).days.flatMap(day => day.slots.filter(slot => slot.available).map(slot => ({ date: day.date, slotId: slot.id })))
  assert.ok(days.length >= 2, 'at least two synthetic delivery slots')
  await db.deliveryBooking.create({ data: { orderId: order.id, ...days[0] } })
  const state = await customerDeliveryChanges(order.id, buyer.id)
  await rescheduleOrderDelivery({ orderId: order.id, userId: buyer.id, ...days[1], version: state.version })
  assert.equal((await db.deliveryBooking.findUnique({ where: { orderId: order.id } })).date, days[1].date)
  assert.equal((await db.invoice.findUnique({ where: { orderId: order.id } })).totalMinor, 1200n)

  const shipment = await db.shipment.create({ data: { orderId: order.id, waybill: stamp, carrier: 'fixture', status: 'OUT_FOR_DELIVERY', costMinor: 200n, currency: 'IRT',
    packages: { create: { position: 1, carrier: 'fixture', carrierName: 'Fixture', status: 'OUT_FOR_DELIVERY' } } }, include: { packages: true } })
  const parcelId = shipment.packages[0].id
  await db.shipmentEvent.create({ data: { shipmentId: shipment.id, parcelId, status: 'DELIVERY_FAILED' } })
  assert.equal((await listStoreDeliveryAttention()).rows.find(row => row.orderId === order.id).reason, 'DELIVERY_FAILED')
  await db.shipmentEvent.create({ data: { shipmentId: shipment.id, parcelId, status: 'REDELIVERY_SCHEDULED', retryDay: days[1].date } })
  assert.ok(!(await listStoreDeliveryAttention()).rows.some(row => row.orderId === order.id))
  const financial = (await orderContributionReport(30, 1, order.id)).rows[0]
  assert.deepEqual([financial.goods, financial.shipping, financial.fee, financial.contribution], ['500', '200', '0', '500'])
  await db.shipment.update({ where: { id: shipment.id }, data: { status: 'DELIVERED', costMinor: 0n } })
  await db.productDelivery.update({ where: { orderId: order.id }, data: { status: 'DELIVERED', deliveredAt: new Date() } })
  assert.equal((await orderContributionReport(30, 1, order.id)).rows[0].contribution, null)

  const form = new FormData()
  form.set('kind', 'RETURN'); form.set('reason', 'changed_mind'); form.set('resolution', 'EXCHANGE')
  form.set('lines', JSON.stringify([{ line: 0, quantity: 1 }]))
  const request = new NextRequest('http://localhost/api/store/orders/' + order.id + '/returns', { method: 'POST', body: form })
  await createReturnRequest(request, buyer.id, order.id)
  assert.equal((await customerReturnInfo(buyer.id, order.id)).requests[0].resolution, 'EXCHANGE')
  assert.equal(await customerReturnInfo(other.id, order.id), null)

  await db.stockAlert.createMany({ data: [next, other].map((person, index) => ({ userId: person.id, productId: product.id, variantId: alt.id, createdAt: new Date(Date.now() - 5000 + index) })) })
  const batch = await Promise.all([runStockAlerts(), runStockAlerts()])
  assert.equal(batch.reduce((sum, result) => sum + result.sent, 0), 1)
  assert.equal((await db.userNotification.findFirst({ where: { userId: next.id, kind: 'STOCK_BACK' } })).href, `/products/${stamp}?variant=${alt.id}`)
  assert.equal((await planStockPurchases(14)).rows.find(row => row.variantId === alt.id).suggested, '3')

  const forecastProduct = await db.product.create({ data: { ...base, slug: `${stamp}-forecast`, name: 'Forecast product', stock: 100, variants: { create: [
    { name: 'Later arrival', sku: `${stamp}-forecast-later`, stock: 2 },
    { name: 'Earlier arrival', sku: `${stamp}-forecast-earlier`, stock: 2 },
    { name: 'Insufficient early arrival', sku: `${stamp}-forecast-small`, stock: 2 },
    { name: 'Arrival at depletion', sku: `${stamp}-forecast-exact`, stock: 2 },
    { name: 'Receipts outside online stock', sku: `${stamp}-forecast-offline`, stock: 2 },
  ] } }, include: { variants: { orderBy: { id: 'asc' } } } })
  const [late, early, partialEarly, exact, unavailable] = forecastProduct.variants
  const now = new Date()
  await db.order.create({ data: {
    userId: buyer.id, productId: forecastProduct.id, status: 'PAID', totalAmount: 150, totalMinor: 150n, currency: 'IRT',
    invoice: { create: { userId: buyer.id, kind: 'BILLING', number: `${stamp}-forecast`, status: 'PAID', paidAt: now, total: 150, totalMinor: 150n, currency: 'IRT' } },
    lines: { create: forecastProduct.variants.map((variant, line) => ({ productId: forecastProduct.id, variantId: variant.id, line, name: variant.name, kind: 'PHYSICAL', quantity: 30, totalMinor: 30n, unitPriceMinor: 1n, currency: 'IRT' })) },
  } })
  const location = await db.stockLocation.findFirstOrThrow({ where: { isDefault: true } })
  const unusableLocations = await Promise.all([
    db.stockLocation.create({ data: { name: stamp + '-offline', sellsOnline: false } }),
    db.stockLocation.create({ data: { name: stamp + '-closed', active: false } }),
  ])
  const purchases = [[late, 10, 60], [early, 1, 60], [partialEarly, 1, 1], [partialEarly, 10, 59], [exact, 2, 60],
    ...unusableLocations.map(row => [unavailable, 1, 30, row.id])]
  for (const [variant, afterDays, quantity, locationId = location.id] of purchases) {
    const number = `${stamp}-${variant.id}-${afterDays}-${locationId}`
    await db.stockPurchase.create({ data: {
      number, requestId: number, fingerprint: 'a'.repeat(64), supplier: 'Fixture supplier', locationId,
      totalCostMinor: BigInt(quantity), expectedAt: new Date(+now + afterDays * 86_400_000),
      lines: { create: { productId: forecastProduct.id, variantId: variant.id, itemKey: `${forecastProduct.id}:${variant.id}`, name: variant.name, quantity, unitCostMinor: 1n } },
    } })
  }
  for (const zone of ['UTC', 'Asia/Tehran']) {
    const forecast = await db.$transaction(async tx => {
      await tx.$queryRaw`SELECT set_config('TimeZone', ${zone}, true)`
      const loadForZone = require('./connected-source-loader.cjs')({
        '@/platform/database/prisma': { db: tx },
        '@/modules/store/server/catalog': { getStoreSettings: async () => ({ lowStockDefault: 4 }) },
      })
      return loadForZone('src/modules/catalog/server/supply-planning.ts').planStockPurchases(14, now)
    })
    assert.deepEqual(forecast.rows.filter(row => row.productId === forecastProduct.id)
      .map(({ variantId, sold, suggested, stockDays, runsOutBeforeSupply, incoming, expected }) =>
        [variantId, sold, suggested, stockDays, runsOutBeforeSupply, incoming, expected]), [
      [unavailable.id, '30', '12', '2', true, '60', '0'],
      [late.id, '30', '0', '2', true, '60', '60'],
      [partialEarly.id, '30', '0', '2', true, '60', '60'],
    ], 'forecast uses the same exact payment and receipt bounds in ' + zone)
  }

  for (const stage of ['variant', 'address', 'shipping']) await recordStoreProductStages(stage, mobile, [product.id])
  const funnel = await storeFunnelReport(7, { query: stamp, device: 'mobile', page: 1 })
  assert.deepEqual([funnel.totals.variants, funnel.totals.addresses, funnel.totals.shippingChoices], [1, 1, 1])
  console.log('Store development pack passed: address quote and reschedule, delivery exceptions, exchange preference, restock race, compatibility, bundle review, procurement, margins, quality and funnel')
}

main().catch(error => { console.error(error.stack); process.exitCode = 1 }).finally(() => db.$disconnect())
