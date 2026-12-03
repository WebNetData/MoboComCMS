const assert = require('node:assert/strict')
const { randomUUID, randomBytes } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
process.env.STORE_DELIVERY_KEY ||= 'a'.repeat(64)
const db = new PrismaClient(), stamp = `review-${randomUUID()}`, users = [], products = [], guestCarts = [], settings = new Map()
let viewer, enabled = true
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db }, react: { ...require('react'), cache: fn => fn },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  'next-auth/jwt': { getToken: async () => viewer ? { uid: String(viewer.id), authAt: Date.now() } : null },
  '@/extensions/server/modules': { isModuleEnabled: async () => enabled, moduleGuard: async () => enabled ? null : Response.json({ error: 'off' }, { status: 404 }) },
  '@/extensions/server/runtime': { emitExtensionEvent: async () => {} },
  '@/modules/notifications/server/inbox': { createInboxEvent: async () => {}, invoicePaidEvent: async () => {} },
})
const checkout = load('src/modules/checkout/server/checkout.ts')
const api = load('src/modules/store/server/http/checkout-review.ts')
const { sealAnswers } = load('src/modules/store/server/order-inputs.ts')
const { assertDestinationSalesOpen } = load('src/modules/store/server/order-acceptance.ts')
const { setDigitalMode } = load('src/modules/store/server/digital-codes.ts')
const req = (body, origin = true, guestToken = '') => new NextRequest('http://localhost/api/store/checkout-review', { method: 'POST', headers: { ...(origin ? { Origin: 'http://localhost' } : {}), ...(guestToken ? { Cookie: `mc_cart=${guestToken}` } : {}), 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
async function set(key, value) { if (!settings.has(key)) settings.set(key, await db.setting.findUnique({ where: { key } })); await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } }) }
async function snapshot() {
  const where = { userId: { in: users } }
  return { orders: await db.order.findMany({ where }), invoices: await db.invoice.findMany({ where }), tx: await db.walletTx.findMany({ where }), wallets: await db.walletAccount.findMany({ where }), products: await db.product.findMany({ where: { id: { in: products } }, select: { id: true, stock: true, priceMinor: true, purchaseInfo: true } }), cartState: await db.cart.findMany({ where: { OR: [where, { id: { in: guestCarts } }] }, orderBy: { id: 'asc' } }), carts: await db.cartLine.findMany({ where: { cart: { OR: [where, { id: { in: guestCarts } }] } }, orderBy: { id: 'asc' } }), reservations: await db.inventoryReservation.count(), bookings: await db.deliveryBooking.count(), redemptions: await db.promotionRedemption.count() }
}
async function main() {
  for (const suffix of ['buyer', 'foreign']) { const user = await db.user.create({ data: { email: `${stamp}-${suffix}@example.invalid`, passwordHash: '!', role: 'CUSTOMER', smsAlerts: false, emailAlerts: false, pushAlerts: false } }); users.push(user.id) }
  viewer = await db.user.findUniqueOrThrow({ where: { id: users[0] } })
  await set('storeEnabled', 'true'); await set('store.delivery.v1', JSON.stringify({ enabled: false })); await set('shipping.carriers.v1', JSON.stringify({ enabled: false }))
  const expectedOn = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)
  const terms = { format: 'ACCOUNT', includes: ['حساب آزمایشی'], preparationHours: 24, requirements: 'مرورگر', support: 'پشتیبانی آزمایشی', instructions: 'راهنمای خرید', validityDays: 30,
    preorder: { expectedOn, delayPolicy: 'در صورت تأخیر، وضعیت را در گفت‌وگوی سفارش اعلام می‌کنیم.' } }
  const product = await db.product.create({ data: { slug: stamp, name: 'خدمت آزمایشی', kind: 'VIRTUAL', digitalMode: 'MANUAL', stock: -1, active: true, approval: 'APPROVED', price: 2500, priceMinor: 2500n, currency: 'IRT', purchaseInfo: JSON.stringify(terms) } }); products.push(product.id)
  await db.walletAccount.create({ data: { userId: viewer.id, currency: 'IRR', balanceMinor: 100000n } })
  const fixtureAnswer = 'synthetic-login-value-only'
  const sealed = sealAnswers([{ key: 'account', label: 'نشانی حساب', kind: 'text', value: 'sample@example.invalid' }, { key: 'password', label: 'گذرواژه', kind: 'secret', value: fixtureAnswer }])
  const cart = await db.cart.create({ data: { userId: viewer.id, token: stamp, lines: { create: { productId: product.id, quantity: 1, inputs: sealed } } } })
  const command = { userId: viewer.id, lines: [{ productId: product.id, quantity: 1, inputs: sealed }], idempotencyKey: randomUUID(), siteUrl: 'http://localhost', payWith: 'wallet' }
  const before = await snapshot()
  let review = await checkout.previewStoreCheckout(command)
  assert(review.ok, JSON.stringify(review)); assert.equal(review.data.total, 2500); assert.equal(review.data.amountDue, 0); assert.equal(review.data.walletApplied, 2500)
  assert.equal(review.data.lines[0].inputs[0].value, 'sample@example.invalid')
  assert.deepEqual(review.data.lines[0].purchaseInfo.preorder, terms.preorder)
  assert.equal((await checkout.executeCheckout(command)).code, 'REVIEW_REQUIRED', 'payment cannot start before the preorder conditions are reviewed')
  assert(!JSON.stringify(review).includes(fixtureAnswer), 'secret answers must never leave the preview')
  assert.match(review.data.fingerprint, /^[a-f0-9]{64}$/)
  assert.deepEqual(await snapshot(), before, 'a successful review creates no financial/reservation/cart writes')
  const stable = await checkout.previewStoreCheckout(command); assert.equal(stable.data.fingerprint, review.data.fingerprint)
  await assert.rejects(setDigitalMode(product.id, 'CODES'), /پیش‌سفارش/)
  assert.equal((await api.POST_review(req({}, false))).status, 403, 'explicit Origin required')
  let response = await api.POST_review(req({})); assert.equal(response.status, 200, await response.clone().text()); assert.match(response.headers.get('cache-control'), /no-store/)
  const httpReview = (await response.json()).review; assert.equal(httpReview.fingerprint, review.data.fingerprint)
  viewer = await db.user.findUniqueOrThrow({ where: { id: users[1] } }); assert.equal((await api.POST_review(req({}))).status, 409, 'another buyer has no access to the first cart')
  viewer = null; assert.equal((await api.POST_review(req({}))).status, 401)
  viewer = await db.user.findUniqueOrThrow({ where: { id: users[0] } }); enabled = false; assert.equal((await api.POST_review(req({}))).status, 404); enabled = true
  assert.equal((await checkout.previewStoreCheckout({ ...command, membershipPlanId: 1 })).code, 'BAD_ITEM')
  const reviewedCommand = { ...command, expectedReview: review.data.fingerprint }
  await db.product.updateMany({ where: { id: product.id }, data: { purchaseInfo: JSON.stringify({ ...terms, preorder: { ...terms.preorder, expectedOn: '2020-01-01' } }) } })
  assert.equal((await checkout.previewStoreCheckout(command)).code, 'STORE_PREORDER_ENDED')
  await db.product.updateMany({ where: { id: product.id }, data: { purchaseInfo: JSON.stringify({ ...terms, preorder: { ...terms.preorder, delayPolicy: 'شرط تازه برای تأخیر' } }) } })
  await assert.rejects(db.$transaction(tx => assertDestinationSalesOpen(tx, [{ productId: product.id, variantId: null, purchaseInfo: JSON.stringify(terms) }])), { code: 'REVIEW_CHANGED' })
  assert.equal((await checkout.executeCheckout(reviewedCommand)).code, 'REVIEW_CHANGED')
  await db.product.updateMany({ where: { id: product.id }, data: { purchaseInfo: JSON.stringify(terms) } })
  await db.product.updateMany({ where: { id: product.id }, data: { price: 2600, priceMinor: 2600n } })
  assert.equal((await checkout.executeCheckout(reviewedCommand)).code, 'REVIEW_CHANGED', 'a higher current price cannot silently replace a reviewed one')
  await db.product.updateMany({ where: { id: product.id }, data: { price: 2500, priceMinor: 2500n, purchaseInfo: JSON.stringify({ ...terms, requirements: 'شرط تازه' }) } })
  assert.equal((await checkout.executeCheckout(reviewedCommand)).code, 'REVIEW_CHANGED', 'changed purchase terms invalidate approval even at the same price')
  await db.product.updateMany({ where: { id: product.id }, data: { purchaseInfo: JSON.stringify(terms) } })
  assert.equal((await checkout.executeCheckout({ ...reviewedCommand, lines: [{ ...command.lines[0], inputs: sealAnswers([{ key: 'account', label: 'نشانی حساب', kind: 'text', value: 'changed@example.invalid' }]) }] })).code, 'REVIEW_CHANGED', 'different destination inputs invalidate approval')
  assert.equal((await checkout.executeCheckout({ ...reviewedCommand, expectedReview: 'invalid' })).code, 'REVIEW_CHANGED')
  assert.deepEqual(await snapshot(), before, 'rejected stale reviews still create no financial effects')
  const placed = await checkout.executeCheckout(reviewedCommand); assert(placed.ok, JSON.stringify(placed)); assert.equal(placed.data.paid, true)
  const order = await db.order.findUniqueOrThrow({ where: { id: placed.data.orderId }, include: { invoice: true, lines: true } })
  assert.equal(order.totalMinor, 2500n); assert.equal(order.invoice.totalMinor, 2500n); assert.equal(order.invoice.walletAppliedMinor, 2500n)
  assert.equal(await db.walletTx.count({ where: { orderId: order.id, type: 'PURCHASE' } }), 1)
  await db.product.updateMany({ where: { id: product.id }, data: { price: 9999, priceMinor: 9999n } })
  const replay = await checkout.executeCheckout(reviewedCommand); assert.equal(replay.data.orderId, order.id, 'ambiguous-response retry preserves the original paid order')
  assert.equal(await db.walletTx.count({ where: { orderId: order.id, type: 'PURCHASE' } }), 1)
  assert.equal(JSON.parse((await db.orderLine.findFirstOrThrow({ where: { orderId: order.id } })).purchaseInfo).requirements, terms.requirements)
  assert.equal((await db.cartLine.findFirstOrThrow({ where: { cartId: cart.id } })).inputs, sealed, 'preview and direct placement never consume the cart')
  const physical = await db.product.create({ data: { slug: stamp + '-physical', name: 'کالای فیزیکی آزمایشی', kind: 'PHYSICAL', stock: 10, active: true, approval: 'APPROVED', price: 2500, priceMinor: 2500n, currency: 'IRT' } }); products.push(physical.id)
  const address = await db.userAddress.create({ data: { userId: viewer.id, title: 'مقصد آزمایشی', recipient: 'گیرنده آزمایشی', mobile: '09121111111', province: 'مازندران', city: 'قائم‌شهر', address: 'نشانی اولیهٔ ساختگی', postalCode: '1111111111' } })
  const physicalCommand = { userId: viewer.id, productId: physical.id, addressId: address.id, idempotencyKey: randomUUID(), siteUrl: 'http://localhost', payWith: 'wallet' }
  const physicalBefore = await snapshot(), physicalReview = await checkout.previewStoreCheckout(physicalCommand)
  assert(physicalReview.ok, JSON.stringify(physicalReview)); assert(physicalReview.data.destination.includes('نشانی اولیهٔ ساختگی'))
  assert.equal((await checkout.previewStoreCheckout({ ...physicalCommand, userId: users[1] })).code, 'ADDRESS_NOT_FOUND')
  await db.userAddress.updateMany({ where: { id: address.id, userId: viewer.id }, data: { address: 'نشانی تازهٔ ساختگی' } })
  const currentDestination = await checkout.previewStoreCheckout(physicalCommand)
  assert(currentDestination.data.destination.includes('نشانی تازهٔ ساختگی'), 'review renders the authoritative current address, not an older browser prop')
  assert.equal((await checkout.executeCheckout({ ...physicalCommand, expectedReview: physicalReview.data.fingerprint })).code, 'REVIEW_CHANGED')
  assert.deepEqual(await snapshot(), physicalBefore, 'physical review and stale-address rejection do not reserve or debit')
  await db.product.updateMany({ where: { id: product.id }, data: { price: 2500, priceMinor: 2500n } })
  const guestToken = randomBytes(24).toString('hex')
  const guestCart = await db.cart.create({ data: { token: guestToken, reminderCount: 2, lines: { create: { productId: product.id, quantity: 2 } } } }); guestCarts.push(guestCart.id)
  const beforeGuestReview = await snapshot()
  response = await api.POST_review(req({}, true, guestToken)); assert.equal(response.status, 200, await response.clone().text())
  assert.equal((await response.json()).review.lines[0].quantity, 1, 'owned preview does not silently merge the guest cart')
  assert.deepEqual(await snapshot(), beforeGuestReview, 'guest-cookie review cannot claim, merge, delete or reset either cart')
  viewer = await db.user.findUniqueOrThrow({ where: { id: users[1] } })
  await db.walletAccount.create({ data: { userId: viewer.id, currency: 'IRR', balanceMinor: 100000n } })
  const beforeUnclaimedReview = await snapshot()
  response = await api.POST_review(req({}, true, guestToken)); assert.equal(response.status, 200, await response.clone().text())
  assert.equal((await response.json()).review.lines[0].quantity, 2)
  assert.deepEqual(await snapshot(), beforeUnclaimedReview, 'a guest-only preview also remains read-only')
  const cartOwner = load('src/modules/store/server/cart.ts')
  await cartOwner.cartCheckoutLines({ userId: viewer.id, token: guestToken })
  assert.equal((await db.cart.findUniqueOrThrow({ where: { id: guestCart.id } })).userId, viewer.id, 'normal checkout retains its original explicit merge/claim behavior')
  console.log('PASS Store checkout review: real read-only quote, exact financial placement/replay, masked inputs, fresh terms/price/destination approval, module/Origin/owner denials')
}
main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  const orders = await db.order.findMany({ where: { userId: { in: users } } }), orderIds = orders.map(row => row.id)
  for (const model of ['fulfillmentJob', 'promotionRedemption', 'walletTx', 'payment', 'invoice', 'inventoryReservation', 'deliveryBooking', 'orderEvent', 'productDelivery', 'orderLine']) await db[model].deleteMany({ where: { orderId: { in: orderIds } } })
  await db.order.deleteMany({ where: { id: { in: orderIds } } }); await db.cart.deleteMany({ where: { OR: [{ userId: { in: users } }, { id: { in: guestCarts } }] } }); await db.product.deleteMany({ where: { id: { in: products } } }); await db.userAddress.deleteMany({ where: { userId: { in: users } } })
  await db.walletAccount.deleteMany({ where: { userId: { in: users } } }); await db.user.deleteMany({ where: { id: { in: users } } })
  for (const [key, row] of settings) { if (row) await db.setting.updateMany({ where: { key }, data: { value: row.value } }); else await db.setting.deleteMany({ where: { key } }) }
  await db.$disconnect()
})
