// Real PostgreSQL money/quote/authorization regressions. Only outbound side effects and cache are doubled.
const assert = require('node:assert/strict'), { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client'), { NextRequest } = require('next/server')
assert(/^postgres/.test(process.env.DATABASE_URL || '') && /test|check/i.test(new URL(process.env.DATABASE_URL).pathname), 'Disposable PostgreSQL required')
assert(process.getuid?.() !== 0, 'Run as an unprivileged user without .env')
const prisma = new PrismaClient(), stamp = 'ship-checkout-' + Date.now(), users = [], products = [], locations = [], promotions = [], settings = new Map()
let viewer = null, auditFault = false, moduleOn = true, delayBookings = false
const wrap = client => new Proxy(client, { get(target, key) {
  if (key === '$transaction') return (work, options) => target.$transaction(tx => work(wrap(tx)), options)
  if (key === 'auditLog') return new Proxy(target[key], { get(model, method) {
    if (method === 'create') return args => { if (auditFault) throw Error('injected shipping audit fault'); return model.create(args) }
    return typeof model[method] === 'function' ? model[method].bind(model) : model[method]
  } })
  if (key === 'deliveryBooking') return new Proxy(target[key], { get(model, method) {
    if (method === 'findMany') return async args => { const result = await model.findMany(args); if (delayBookings) await new Promise(resolve => setTimeout(resolve, 100)); return result }
    return typeof model[method] === 'function' ? model[method].bind(model) : model[method]
  } })
  return typeof target[key] === 'function' ? target[key].bind(target) : target[key]
} })
const db = wrap(prisma), load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db }, react: { ...require('react'), cache: fn => fn },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  'next-auth/jwt': { getToken: async () => viewer ? { uid: String(viewer.id), authAt: Date.now() } : null },
  '@/extensions/server/modules': { isModuleEnabled: async () => moduleOn, moduleGuard: async () => moduleOn ? null : Response.json({ error: 'off' }, { status: 404 }) },
  '@/extensions/server/runtime': { emitExtensionEvent: async () => {} },
  '@/modules/notifications/server/inbox': { createInboxEvent: async () => {}, invoicePaidEvent: async () => {} },
})
const carriers = load('src/modules/shipping/server/carriers.ts'), api = load('src/modules/shipping/server/http/carriers.ts')
const checkout = load('src/modules/checkout/server/checkout.ts'), delivery = load('src/modules/shipping/server/shipping.ts')
const req = (path, method = 'GET', body, origin = true) => new NextRequest('http://localhost' + path, { method, headers: { ...(origin ? { Origin: 'http://localhost' } : {}), 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })
async function set(key, value) { if (!settings.has(key)) settings.set(key, await db.setting.findUnique({ where: { key } })); await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } }) }
async function main() {
  for (const [name, role] of [['staff', 'ADMIN'], ['buyer', 'CUSTOMER'], ['foreign', 'CUSTOMER']]) {
    const user = await db.user.create({ data: { email: `${stamp}-${name}@example.invalid`, passwordHash: '!', name, role, totpEnabledAt: role === 'ADMIN' ? new Date() : null, smsAlerts: false, emailAlerts: false, pushAlerts: false } }); users.push(user.id)
  }
  const [staff, buyer, foreign] = await Promise.all(users.map(id => db.user.findUniqueOrThrow({ where: { id } })))
  await set('storeEnabled', 'true'); await set('siteUrl', 'http://localhost'); await set('store.delivery.v1', JSON.stringify({ enabled: false }))
  await set('shipping.carriers.v1', JSON.stringify({ enabled: false }))
  const original = await carriers.getCarrierSettings(), carrier = { ...original.carriers[0], id: 'qa-local', name: 'روش ساختگی آزمون', enabled: true, pricing: 'flat', flatRial: 5000, extraRial: 0, areaIds: ['qa-radius'], maxOrderRial: 9500, zones: { city: true, province: true, country: true } }
  const config = { ...original, enabled: true, originProvince: 'مازندران', originCity: 'قائم‌شهر', originPin: { lat: 36.46, lng: 52.86 }, areas: [{ id: 'qa-radius', label: 'محدوده ساختگی آزمون', shape: 'radius', radiusKm: 5, enabled: true, priority: 1 }], carriers: [carrier], freeRules: [{ id: 'qa-free', label: 'رایگان ساختگی', enabled: true, minRial: 15000, area: 'country', carrierIds: [carrier.id], areaIds: ['qa-radius'] }] }
  viewer = staff
  const context = { req: req('/api/admin/shipping/carriers', 'PUT'), actor: staff, expected: carriers.carrierSettingsRevision(original) }
  await db.setting.deleteMany({ where: { key: 'shipping.carriers.v1' } })
  let release, ready, savedFirst = false
  const gate = new Promise(resolve => { release = resolve }), read = new Promise(resolve => { ready = resolve })
  const heldDefault = db.$transaction(async tx => {
    await carriers.quoteOptions({ lines: [], dest: { province: 'تهران', city: 'تهران' }, itemMinor: 1000n, currency: 'IRT' }, tx)
    ready(); await gate
  })
  await read
  const firstSave = carriers.saveCarrierSettings(config, context).then(() => { savedFirst = true })
  try { await new Promise(resolve => setTimeout(resolve, 100)); assert.equal(savedFirst, false, 'first-time setup waits for the in-flight default shipping quote') }
  finally { release(); await Promise.all([heldDefault, firstSave]) }
  const revision = carriers.carrierSettingsRevision(await carriers.getCarrierSettings())
  await assert.rejects(carriers.saveCarrierSettings(config, context), error => error.status === 409)
  const before = (await db.setting.findUniqueOrThrow({ where: { key: 'shipping.carriers.v1' } })).value
  auditFault = true
  await assert.rejects(carriers.saveCarrierSettings({ ...config, enabled: false }, { ...context, expected: revision }), /injected shipping audit fault/)
  auditFault = false
  assert.equal((await db.setting.findUniqueOrThrow({ where: { key: 'shipping.carriers.v1' } })).value, before, 'failed audit rolls back settings and revision')
  assert.equal((await api.PUT_carriers(req('/api/admin/shipping/carriers', 'PUT', { settings: config, revision }, false))).status, 403, 'Origin is mandatory')
  viewer = buyer
  assert.equal((await api.PUT_carriers(req('/api/admin/shipping/carriers', 'PUT', { settings: config, revision }))).status, 403)
  const location = await db.stockLocation.create({ data: { name: stamp, sellsOnline: true } }); locations.push(location.id)
  const purchaseSnapshots = new Map()
  for (const [kind, price] of [['PHYSICAL', 1000], ['VIRTUAL', 9000]]) {
    const purchaseInfo = kind === 'PHYSICAL'
      ? { format: 'PHYSICAL', includes: ['Synthetic physical item'], preparationHours: 0, requirements: '', support: '', instructions: 'Synthetic care instructions', validityDays: 0 }
      : { format: 'ACCOUNT', includes: ['Synthetic digital account'], preparationHours: 24, requirements: 'Synthetic requirement', support: 'Synthetic support', instructions: 'Synthetic account instructions', validityDays: 30 }
    const product = await db.product.create({ data: { slug: stamp + kind, name: stamp + kind, kind, purchaseInfo: JSON.stringify(purchaseInfo), digitalMode: kind === 'PHYSICAL' ? 'MANUAL' : 'MANUAL', active: true, approval: 'APPROVED', price, priceMinor: BigInt(price), currency: 'IRT', stock: 20, weightGrams: 500 } }); products.push(product.id); purchaseSnapshots.set(product.id, purchaseInfo)
    await db.locationStock.create({ data: { locationId: location.id, productId: product.id, itemKey: product.id + ':0', quantity: 20 } })
  }
  const address = await db.userAddress.create({ data: { userId: buyer.id, title: 'ساختگی', recipient: 'گیرنده آزمایشی', mobile: '09120000001', province: 'مازندران', city: 'قائم‌شهر', address: 'نشانی ساختگی مخصوص آزمون', postalCode: '1456789345', lat: 36.461, lng: 52.861 } })
  await db.cart.create({ data: { userId: buyer.id, token: stamp, lines: { create: products.map(productId => ({ productId, variantKey: 0, quantity: 1 })) } } })
  const promotion = await db.promotion.create({ data: { code: 'SHIP_' + Date.now(), kind: 'PERCENT', percentBps: 1000, currency: 'IRT', perUserLimit: 5 } })
  promotions.push(promotion.id)
  await db.walletAccount.create({ data: { userId: buyer.id, currency: 'IRR', balanceMinor: 200000n } })
  viewer = foreign
  assert.equal((await api.GET_quotes(req('/api/shipping/quotes?addressId=' + address.id))).status, 404)
  viewer = buyer
  moduleOn = false
  assert.equal((await api.GET_quotes(req('/api/shipping/quotes?addressId=' + address.id))).status, 404)
  moduleOn = true
  for (const [field, permission] of [['shippingFragile', 'allowFragile'], ['shippingBulky', 'allowBulky']]) {
    await db.product.updateMany({ where: { id: products[0] }, data: { [field]: true } })
    await carriers.saveCarrierSettings({ ...config, carriers: [{ ...carrier, [permission]: false }] })
    const refusal = await api.GET_quotes(req(`/api/shipping/quotes?addressId=${address.id}&discountCode=${promotion.code}`))
    assert.equal(refusal.status, 200); assert(!(await refusal.json()).options.some(row => row.ok), field + ' is enforced from the product row')
    await db.product.updateMany({ where: { id: products[0] }, data: { [field]: false } })
  }
  await carriers.saveCarrierSettings(config)
  const response = await api.GET_quotes(req(`/api/shipping/quotes?addressId=${address.id}&discountCode=${promotion.code}`))
  assert.equal(response.status, 200); const quote = await response.json(), option = quote.options.find(row => row.ok)
  assert(option, JSON.stringify(quote)); assert.equal(option.feeMinor, '500'); assert.equal(quote.itemsTotal, 9000)
  assert.equal(option.free, false, 'virtual products cannot unlock physical free shipping')
  const simulator = '/api/admin/shipping/simulator'
  const simulation = { province: address.province, city: address.city, geo: { lat: address.lat, lng: address.lng }, lines: [{ productId: products[0], quantity: 1 }] }
  const simulate = (body, origin = true) => api.POST_simulatorQuote(req(simulator, 'POST', body, origin))
  assert.equal((await simulate(simulation)).status, 403)
  viewer = staff
  assert.equal((await simulate(simulation, false)).status, 403)
  const found = await api.GET_simulatorProducts(req(simulator + '?q=' + stamp))
  assert.deepEqual((await found.json()).products.map(row => row.id), [products[0]])
  const beforeSimulation = await Promise.all([db.order.count(), db.invoice.count(), db.cart.count(), db.shipment.count(), db.inventoryReservation.count()])
  const narrowCap = await (await simulate(simulation)).json()
  assert(!narrowCap.options.some(row => row.ok), 'the ordinary price exceeds the carrier cap without the buyer promotion')
  await carriers.saveCarrierSettings({ ...config, carriers: [{ ...carrier, maxOrderRial: 0 }] })
  const near = await (await simulate(simulation)).json()
  viewer = buyer
  const buyerStandard = await (await api.GET_quotes(req(`/api/shipping/quotes?addressId=${address.id}`))).json()
  assert.equal(near.options.find(row => row.ok).fee, Number(buyerStandard.options.find(row => row.ok).feeMinor))
  viewer = staff
  assert.equal(near.options.find(row => row.ok).total, 1500)
  const far = await (await simulate({ ...simulation, province: 'تهران', city: 'تهران', geo: { lat: 35.72, lng: 51.39 } })).json()
  assert(!far.options.some(row => row.ok))
  assert.equal((await simulate({ ...simulation, lines: [{ productId: products[1], quantity: 1 }] })).status, 404)
  await carriers.saveCarrierSettings({ ...config, carriers: [
    { ...carrier, maxOrderRial: 0 },
    { ...carrier, id: 'qa-collect', name: 'باربری آزمایشی', pricing: 'collect', areaIds: [], maxOrderRial: 0, extraRial: 1000 },
  ] })
  const largeBasket = await (await simulate({ ...simulation, lines: [{ productId: products[0], quantity: 2 }] })).json()
  assert.equal(largeBasket.options.find(row => row.carrierId === carrier.id).free, true)
  const collect = largeBasket.options.find(row => row.carrierId === 'qa-collect')
  assert(collect.ok && collect.collect && collect.fee === 100 && collect.total === 2100)
  assert(largeBasket.weightGrams > near.weightGrams)
  assert.deepEqual(await Promise.all([db.order.count(), db.invoice.count(), db.cart.count(), db.shipment.count(), db.inventoryReservation.count()]), beforeSimulation)
  await carriers.saveCarrierSettings(config)
  viewer = buyer
  const command = { userId: buyer.id, lines: products.map(productId => ({ productId, quantity: 1 })), addressId: address.id, carrierId: carrier.id, discountCode: promotion.code, payWith: 'wallet', siteUrl: 'http://localhost', idempotencyKey: randomUUID(), expectedShipping: { carrierId: carrier.id, feeMinor: option.feeMinor, currency: 'IRT', revision: quote.revision } }
  await carriers.saveCarrierSettings({ ...config, enabled: false })
  const cartApi = load('src/modules/store/server/http/routes.ts')
  assert.equal((await cartApi.POST_cartCheckout(req('/api/cart/checkout', 'POST', command))).status, 409, 'cart HTTP must forward the accepted quote when a carrier becomes disabled')
  assert.equal((await db.walletAccount.findUniqueOrThrow({ where: { userId_currency: { userId: buyer.id, currency: 'IRR' } } })).balanceMinor, 200000n)
  await carriers.saveCarrierSettings(config)
  assert.equal((await checkout.executeCheckout({ ...command, expectedShipping: { ...command.expectedShipping, feeMinor: '0' } })).status, 409)
  const result = await checkout.executeCheckout(command); assert(result.ok, JSON.stringify(result)); assert(result.data.paid)
  const order = await db.order.findUniqueOrThrow({ where: { id: result.data.orderId }, include: { invoice: true, lines: { orderBy: { line: 'asc' } } } })
  assert.equal(order.totalMinor, 9500n); assert.equal(order.invoice.totalMinor, 9500n); assert.equal(order.invoice.discountMinor, 1000n)
  assert.deepEqual(order.lines.map(line => JSON.parse(line.purchaseInfo)), products.map(id => purchaseSnapshots.get(id)), 'checkout freezes the purchase guide with each order line')
  assert.deepEqual(order.lines.map(line => line.deliveryMode), ['PHYSICAL', 'MANUAL'], 'checkout freezes each line delivery mode')
  assert.equal(JSON.parse(order.meta).shipping.areaId, 'qa-radius'); assert.equal(JSON.parse(order.meta).shippingMinor, '500')
  assert.equal((await db.walletAccount.findUniqueOrThrow({ where: { userId_currency: { userId: buyer.id, currency: 'IRR' } } })).balanceMinor, 105000n)
  await carriers.saveCarrierSettings({ ...config, enabled: false })
  await db.product.updateMany({ where: { id: products[1] }, data: { purchaseInfo: JSON.stringify({ format: 'CODE', includes: ['Changed catalog promise'], preparationHours: 0, requirements: '', support: '', instructions: 'Changed later', validityDays: 0 }), priceMinor: 99000n, price: 99000 } })
  assert.equal((await checkout.executeCheckout(command)).data.orderId, order.id, 'retry preserves the original paid snapshot')
  const replayed = await db.order.findUniqueOrThrow({ where: { id: order.id }, include: { invoice: true, lines: { orderBy: { line: 'asc' } } } })
  assert.equal(replayed.invoice.id, order.invoice.id); assert.equal(replayed.invoice.totalMinor, 9500n)
  assert.deepEqual(replayed.lines.map(line => JSON.parse(line.purchaseInfo)), products.map(id => purchaseSnapshots.get(id)), 'catalog edits and idempotent retry never rewrite frozen line promises')
  assert.deepEqual(replayed.lines.map(line => line.deliveryMode), ['PHYSICAL', 'MANUAL'])
  assert.equal(await db.walletTx.count({ where: { orderId: order.id, type: 'PURCHASE' } }), 1)
  await carriers.saveCarrierSettings({ ...config, carriers: [{ ...carrier, maxOrderRial: 0 }] })
  const counter = load('src/modules/store/server/counter-sales/totals.ts')
  const counterQuote = await db.$transaction(tx => counter.counterTotals(tx, { shipment: { locationId: location.id, carrierId: carrier.id, address } }, buyer.id, [{ productId: products[0], kind: 'PHYSICAL', quantity: 1 }], 1000n, 'IRT'))
  assert.equal(counterQuote.shippingMinor, 500n); assert.equal(counterQuote.shipping.shipping.areaId, 'qa-radius', 'counter-to-home retains exact coordinates and frozen area')
  const amendments = load('src/modules/store/server/delivery-changes.ts')
  const changedAddress = await db.userAddress.create({ data: { userId: buyer.id, title: 'مقصد دوم ساختگی', recipient: address.recipient, mobile: address.mobile, province: address.province, city: address.city, address: address.address + ' مقصد دوم', postalCode: address.postalCode, lat: 36.462, lng: 52.862 } })
  const amendment = await amendments.requestDeliveryChange({ orderId: order.id, userId: buyer.id, addressId: changedAddress.id })
  assert.equal(amendment.newFeeMinor, '500', 'address amendments also exclude digital value from free shipping')
  await amendments.decideDeliveryChange({ orderId: order.id, changeId: amendment.id, expectedChangeUpdatedAt: amendment.updatedAt, action: 'approve', acknowledgeFeeDifference: true, actorId: staff.id, scope: { actorId: staff.id, manager: true }, authorize: async () => {}, audit: async () => {} })
  assert.equal((await db.order.findUniqueOrThrow({ where: { id: order.id } })).totalMinor, 9500n, 'approved paid address change never rewrites customer money')
  await delivery.saveDeliverySettings({ enabled: true, leadDays: 1, daysAhead: 2, cutoffHour: 24, closedWeekdays: [], holidays: [], slots: [{ id: 'qa-one', label: 'بازه ساختگی', capacity: 1 }] })
  const day = (await delivery.deliverySchedule()).days[0].date
  const raceOrders = await Promise.all([0, 1].map(() => db.order.create({ data: { userId: buyer.id, productId: products[0], currency: 'IRT', totalMinor: 1000n, totalAmount: 1000 } })))
  delayBookings = true
  const races = await Promise.allSettled(raceOrders.map(row => db.$transaction(tx => delivery.bookDelivery(tx, row.id, day, 'qa-one'))))
  delayBookings = false
  assert.equal(races.filter(row => row.status === 'fulfilled').length, 1, 'exactly one checkout claims the last slot')
  assert.equal(await db.deliveryBooking.count({ where: { orderId: { in: raceOrders.map(row => row.id) } } }), 1)
  console.log('PASS shipping checkout PostgreSQL: owned geo quote, coupon allocation/physical-only threshold, exact wallet/invoice/replay, stale/disabled quote and Origin/module/role denials, settings CAS/audit rollback, last-slot race')
}
main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  auditFault = false
  const orders = await db.order.findMany({ where: { userId: { in: users } } }), orderIds = orders.map(row => row.id)
  for (const model of ['fulfillmentJob', 'promotionRedemption', 'walletTx', 'payment', 'invoice', 'orderDeliveryChange', 'orderPackingCheck', 'inventoryReservation', 'deliveryBooking', 'orderEvent', 'productDelivery', 'orderLine']) await db[model].deleteMany({ where: { orderId: { in: orderIds } } })
  await db.stockMovement.deleteMany({ where: { productId: { in: products } } }); await db.order.deleteMany({ where: { id: { in: orderIds } } })
  await db.cart.deleteMany({ where: { userId: { in: users } } }); await db.userAddress.deleteMany({ where: { userId: { in: users } } })
  await db.locationStock.deleteMany({ where: { productId: { in: products } } }); await db.product.deleteMany({ where: { id: { in: products } } }); await db.stockLocation.deleteMany({ where: { id: { in: locations } } })
  await db.walletAccount.deleteMany({ where: { userId: { in: users } } }); await db.promotion.deleteMany({ where: { id: { in: promotions } } })
  await db.contentRevision.deleteMany({ where: { actorId: { in: users } } }); await db.auditLog.deleteMany({ where: { actorUserId: { in: users } } }); await db.user.deleteMany({ where: { id: { in: users } } })
  for (const [key, row] of settings) { if (row) await db.setting.updateMany({ where: { key }, data: { value: row.value } }); else await db.setting.deleteMany({ where: { key } }) }
  await prisma.$disconnect()
})
