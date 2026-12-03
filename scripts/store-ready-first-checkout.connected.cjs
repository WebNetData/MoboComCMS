const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const source = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
let buyer, location, promotion
const products = []
const savedSettings = new Map()
const load = source({
  '@/platform/database/prisma': { db }, react: { ...require('react'), cache: fn => fn },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  'next-auth/jwt': { getToken: async () => buyer && ({ uid: String(buyer.id), authAt: Date.now() }) },
  '@/extensions/server/modules': { isModuleEnabled: async () => true, moduleGuard: async () => null },
  '@/extensions/server/runtime': { emitExtensionEvent: async () => {} },
  '@/modules/notifications/server/inbox': { createInboxEvent: async () => {}, invoicePaidEvent: async () => {} },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }) },
})
const checkout = load('src/modules/checkout/server/checkout.ts')
const { GET_cart, POST_cartCheckout } = load('src/modules/store/server/http/routes.ts')
const { POST_review } = load('src/modules/store/server/http/checkout-review.ts')
const { DEFAULT_CARRIER_SETTINGS } = load('src/modules/shipping/domain/carriers.ts')
const stamp = 'ready-first-checkout-' + randomUUID()
const base = 'http://localhost:3000'
const request = (path, body, origin = true) => new NextRequest(base + path, {
  method: body ? 'POST' : 'GET', headers: {
    'Content-Type': 'application/json', ...(origin && { Origin: base }),
    ...(body?.idempotencyKey && { 'Idempotency-Key': body.idempotencyKey }),
  }, ...(body && { body: JSON.stringify(body) }),
})

async function set(key, raw) {
  if (!savedSettings.has(key)) savedSettings.set(key, await db.setting.findUnique({ where: { key } }))
  const value = typeof raw === 'string' ? raw : JSON.stringify(raw)
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
}

async function rate(flatRial, pricing = 'flat', freeOverRial = 0) {
  const post = { ...DEFAULT_CARRIER_SETTINGS.carriers[0], enabled: true, pricing, flatRial, freeOverRial }
  await set('shipping.carriers.v1', { ...DEFAULT_CARRIER_SETTINGS, enabled: true, carriers: [post] })
}

async function main() {
  const carrierId = 'post-pishtaz'
  await set('storeEnabled', 'true')
  await set('siteUrl', base)
  await set('store.delivery.v1', { enabled: false })
  await rate(10000)
  buyer = await db.user.create({ data: {
    email: stamp + '@example.invalid', passwordHash: 'synthetic-only', role: 'CUSTOMER',
    smsAlerts: false, emailAlerts: false, pushAlerts: false,
  } })
  await db.walletAccount.create({ data: { userId: buyer.id, currency: 'IRR', balanceMinor: 500000n } })
  location = await db.stockLocation.create({ data: { name: stamp, sellsOnline: true } })
  const expectedOn = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)
  for (const [index, name] of ['Ready test item', 'Preordered test item'].entries()) {
    const row = await db.product.create({ data: {
      slug: stamp + index, name, kind: 'PHYSICAL', active: true, approval: 'APPROVED', stock: 10, weightGrams: 500,
      currency: 'IRT', price: 6000, priceMinor: 6000n, purchaseInfo: index === 1 ? JSON.stringify({
        preorder: { expectedOn, delayPolicy: 'در صورت تأخیر فروشگاه به خریدار اطلاع می‌دهد.' },
      }) : '{}',
    } })
    products.push(row.id)
    await db.locationStock.create({ data: { locationId: location.id, productId: row.id, itemKey: row.id + ':0', quantity: 10 } })
  }
  const address = await db.userAddress.create({ data: {
    userId: buyer.id, title: 'مقصد آزمایشی', recipient: 'گیرنده آزمایشی', mobile: '09120000000', province: 'مازندران',
    city: 'قائم‌شهر', address: 'نشانی ساختگی مخصوص آزمون', postalCode: '4761345678',
  } })
  await db.cart.create({ data: { token: stamp, userId: buyer.id, lines: { create: products.map(productId => ({ productId, quantity: 1 })) } } })
  const input = { addressId: address.id, carrierId, payWith: 'wallet' }
  const command = { ...input, userId: buyer.id, lines: products.map(productId => ({ productId, quantity: 1 })), idempotencyKey: randomUUID(), siteUrl: base }
  const review = body => POST_review(request('/api/store/checkout-review', body))
  assert.equal((await POST_review(request('/api/store/checkout-review', input, false))).status, 403)
  assert.equal((await checkout.previewStoreCheckout({ ...command, dispatchChoice: null })).code, 'DISPATCH_CHOICE_INVALID')
  const combined = (await (await review(input)).json()).review
  assert.equal(combined.shipping, 1000)
  assert.equal(combined.dispatch.readyFirstFee, 2000)
  const split = (await (await review({ ...input, dispatchChoice: 'READY_FIRST' })).json()).review
  assert.deepEqual(split.dispatch.groups.map(group => [group.lines, group.fee]), [[[0], 1000], [[1], 1000]])
  assert.equal(split.total, 14000)
  assert.equal(split.walletApplied, 14000)
  assert.notEqual(combined.fingerprint, split.fingerprint)
  assert.equal(await db.order.count({ where: { userId: buyer.id } }), 0)
  assert.equal(await db.walletTx.count({ where: { userId: buyer.id } }), 0)
  assert.equal((await checkout.executeCheckout({ ...command, dispatchChoice: 'READY_FIRST', expectedReview: combined.fingerprint })).code, 'REVIEW_CHANGED')
  assert.equal((await checkout.executeCheckout({ ...command, dispatchChoice: 'READY_FIRST' })).code, 'REVIEW_REQUIRED')
  await rate(12000)
  assert.equal((await checkout.executeCheckout({ ...command, dispatchChoice: 'READY_FIRST', expectedReview: split.fingerprint })).code, 'REVIEW_CHANGED')
  await rate(10000, 'collect')
  assert.equal((await checkout.previewStoreCheckout({ ...command, dispatchChoice: 'READY_FIRST' })).code, 'DISPATCH_CHOICE_UNAVAILABLE')
  assert.equal(await db.order.count({ where: { userId: buyer.id } }), 0)
  await rate(10000, 'flat', 100000)
  promotion = await db.promotion.create({ data: {
    code: 'DISPATCH_' + randomUUID().slice(0, 10).toUpperCase(), kind: 'PERCENT', percentBps: 1000, currency: 'IRT',
  } })
  const discounted = { ...input, discountCode: promotion.code }
  const freeCombined = (await (await review(discounted)).json()).review
  const paidSplit = (await (await review({ ...discounted, dispatchChoice: 'READY_FIRST' })).json()).review
  assert.equal(freeCombined.shipping, 0)
  assert.equal(freeCombined.discount, 1200)
  assert.equal(freeCombined.total, 10800)
  assert.equal(paidSplit.total, 12800, 'a combined discount threshold does not make each individual parcel free')
  assert.deepEqual(paidSplit.dispatch.groups.map(group => group.fee), [1000, 1000])
  await rate(10000)
  const current = (await (await review({ ...input, dispatchChoice: 'READY_FIRST' })).json()).review
  const payload = { ...input, dispatchChoice: 'READY_FIRST', expectedReview: current.fingerprint, idempotencyKey: command.idempotencyKey }
  const committed = await POST_cartCheckout(request('/api/store/cart/checkout', payload))
  const placed = await committed.json()
  assert.equal(committed.status, 200, JSON.stringify(placed))
  const row = await db.order.findFirstOrThrow({ where: { userId: buyer.id }, include: { invoice: true, lines: { orderBy: { line: 'asc' } } } })
  assert.equal(row.status, 'PAID')
  assert.equal(row.totalMinor, 14000n)
  assert.equal(row.invoice.totalMinor, row.totalMinor)
  assert.equal(row.invoice.walletAppliedMinor, row.totalMinor)
  assert.deepEqual(JSON.parse(row.meta).physicalDispatch.groups.map(group => group.lines), [[0], [1]])
  assert.equal(await db.walletTx.count({ where: { orderId: row.id, type: 'PURCHASE' } }), 1)
  const replay = await POST_cartCheckout(request('/api/store/cart/checkout', payload))
  assert.equal(replay.status, 200)
  assert.equal((await replay.json()).orderId, row.id)
  assert.equal(await db.walletTx.count({ where: { orderId: row.id, type: 'PURCHASE' } }), 1)
  assert((await GET_cart(request('/api/store/cart'))).ok)
  console.log('Both dispatch quotes, changed tariff rejection, signed review, one wallet debit, and exact paid dispatch snapshot passed')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  for (const [key, saved] of savedSettings) {
    if (saved) await db.setting.upsert({ where: { key }, create: saved, update: { value: saved.value } })
    else await db.setting.deleteMany({ where: { key } })
  }
  if (buyer) {
    const orders = (await db.order.findMany({ where: { userId: buyer.id }, select: { id: true } })).map(row => row.id)
    for (const model of ['fulfillmentJob', 'walletTx', 'payment', 'invoice', 'inventoryReservation', 'deliveryBooking']) {
      await db[model].deleteMany({ where: { orderId: { in: orders } } })
    }
    await db.order.deleteMany({ where: { id: { in: orders } } })
    await db.cart.deleteMany({ where: { userId: buyer.id } })
    await db.userAddress.deleteMany({ where: { userId: buyer.id } })
    await db.walletAccount.deleteMany({ where: { userId: buyer.id } })
    await db.user.delete({ where: { id: buyer.id } })
  }
  if (location) {
    await db.stockMovement.deleteMany({ where: { locationId: location.id } })
    await db.locationStock.deleteMany({ where: { locationId: location.id } })
    await db.stockLocation.delete({ where: { id: location.id } })
  }
  await db.product.deleteMany({ where: { id: { in: products } } })
  if (promotion) await db.promotion.delete({ where: { id: promotion.id } })
  await db.$disconnect()
})
