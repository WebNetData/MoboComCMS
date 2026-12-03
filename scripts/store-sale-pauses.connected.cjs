const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const base = 'http://localhost', stamp = `sale-pauses-${randomUUID()}`
const users = [], products = [], settings = new Map()
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: fn => fn },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
  '@/extensions/server/modules': { isModuleEnabled: async () => true, moduleGuard: async () => null },
  '@/extensions/server/runtime': { emitExtensionEvent: async () => {} },
})
const api = load('src/modules/catalog/server/http/admin/sale-pauses.ts')
const cart = load('src/modules/store/server/cart.ts')
const checkout = load('src/modules/checkout/server/checkout.ts')
const { assertDestinationSalesOpen, destinationPauseNotice } = load('src/modules/store/server/order-acceptance.ts')

async function set(key, value) {
  settings.set(key, await db.setting.findUnique({ where: { key } }))
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
}
async function user(name, role) {
  const row = await db.user.create({ data: {
    email: `${stamp}-${name}@example.invalid`, passwordHash: 'synthetic-only', role, status: 'ACTIVE',
    smsAlerts: false, emailAlerts: false, pushAlerts: false, ...(role === 'ADMIN' ? { totpEnabledAt: new Date() } : {}),
  } })
  users.push(row.id)
  return row
}
async function product(name, kind = 'VIRTUAL') {
  const row = await db.product.create({ data: {
    name: 'Synthetic service ' + name, slug: stamp + '-' + name, kind, digitalMode: 'MANUAL', active: true, approval: 'APPROVED',
    price: 2500, priceMinor: 2500n, currency: 'IRT', stock: -1,
    variants: { create: ['A', 'B'].map(option => ({ name: `Synthetic option ${option}`, sku: `${stamp}-${name}-${option}`, stock: -1, price: 2500, priceMinor: 2500n })) },
  }, include: { variants: { orderBy: { id: 'asc' } } } })
  products.push(row.id)
  return row
}
const call = async (item, actor, body, origin = true) => {
  const endpoint = new NextRequest(`${base}/api/admin/store/products/${item.id}/sale-pauses`, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-fixture-user': String(actor.id), ...(origin ? { Origin: base } : {}), 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const result = await (body ? api.POST : api.GET)(endpoint, { params: Promise.resolve({ id: String(item.id) }) })
  return { status: result.status, body: await result.json() }
}

async function main() {
  const admin = await user('admin', 'ADMIN'), buyer = await user('buyer', 'CUSTOMER')
  const item = await product('primary'), parcel = await product('physical', 'PHYSICAL')
  const [a, b] = item.variants
  await set('storeEnabled', 'true')
  await set('store.delivery.v1', JSON.stringify({ enabled: false }))
  await set('store.merchandising.v1', '{}')
  await db.walletAccount.create({ data: { userId: buyer.id, currency: 'IRR', balanceMinor: 100000n } })
  const owner = { userId: buyer.id, token: null }
  const command = variantId => ({ userId: buyer.id, productId: item.id, variantId, idempotencyKey: randomUUID(), siteUrl: base, payWith: 'wallet' })
  await cart.addToCart(owner, { productId: item.id, variantId: a.id })
  const first = command(a.id)
  const initialQuote = await checkout.previewStoreCheckout(first)
  assert(initialQuote.ok, JSON.stringify(initialQuote))
  const initial = await call(item, admin)
  assert.equal(initial.status, 200)
  const draft = { action: 'pause', variantId: a.id, notice: 'Synthetic provider maintenance', expected: initial.body.revision }
  assert.equal((await call(item, buyer, draft)).status, 403)
  assert.equal((await call(item, admin, draft, false)).status, 403)
  assert.equal((await call(parcel, admin)).body.supported, false)
  assert.equal((await call(item, admin, { ...draft, variantId: parcel.variants[0].id })).status, 404)
  assert.equal((await call(item, admin, { ...draft, until: new Date(0).toISOString() })).status, 400)
  const resumeLock = Promise.withResolvers()
  const locked = Promise.withResolvers()
  const checking = db.$transaction(async tx => {
    await assertDestinationSalesOpen(tx, [{ productId: item.id, variantId: a.id }])
    locked.resolve()
    await resumeLock.promise
  }, { timeout: 10000 })
  await Promise.race([locked.promise, checking])
  let written = false
  const pause = call(item, admin, draft).finally(() => { written = true })
  try {
    await new Promise(resolve => setTimeout(resolve, 120))
    assert.equal(written, false, 'manager cannot commit while placement holds the catalog lock')
  } finally { resumeLock.resolve() }
  await checking
  const paused = await pause
  assert.equal(paused.status, 200, paused.body.error)
  assert.equal((await call(item, admin, { ...draft, notice: 'Stale editor' })).status, 409)
  assert.equal((await checkout.previewStoreCheckout(first)).code, 'STORE_DESTINATION_PAUSED')
  assert.equal((await checkout.executeCheckout({ ...first, expectedReview: initialQuote.data.fingerprint })).code, 'STORE_DESTINATION_PAUSED')
  await assert.rejects(cart.addToCart(owner, { productId: item.id, variantId: a.id }), { code: 'STORE_DESTINATION_PAUSED' })
  const kept = await cart.cartView(owner)
  assert.equal(kept.lines.length, 1)
  assert.equal(kept.lines[0].issue, draft.notice)
  assert.equal(await db.order.count({ where: { userId: buyer.id } }), 0)
  const neighbor = command(b.id)
  const paid = await checkout.executeCheckout(neighbor)
  assert(paid.ok && paid.data.paid, JSON.stringify(paid))
  const all = await call(item, admin, { ...draft, variantId: null, expected: paused.body.revision, notice: 'Synthetic full service pause' })
  assert.equal(all.status, 200)
  assert.equal((await checkout.previewStoreCheckout(command(b.id))).code, 'STORE_DESTINATION_PAUSED')
  assert.equal((await checkout.executeCheckout(neighbor)).data.orderId, paid.data.orderId)
  const branchOnly = await call(item, admin, { action: 'resume', variantId: null, expected: all.body.revision })
  assert.equal(branchOnly.status, 200)
  assert.equal((await checkout.previewStoreCheckout(command(a.id))).code, 'STORE_DESTINATION_PAUSED')
  assert((await checkout.previewStoreCheckout(command(b.id))).ok)
  const end = new Date(Date.now() + 60000).toISOString()
  const scheduledEnd = await call(item, admin, { ...draft, expected: branchOnly.body.revision, until: end })
  assert.equal(scheduledEnd.status, 200)
  const row = await db.product.findUniqueOrThrow({ where: { id: item.id } })
  assert.equal(destinationPauseNotice(row, a.id, Date.parse(end) - 1), draft.notice)
  assert.equal(destinationPauseNotice(row, a.id, Date.parse(end)), '')
  assert.equal(row.active, true)
  assert.equal(row.stock, -1)
  assert.equal(row.priceMinor, 2500n)
  const open = await call(item, admin, { action: 'resume', variantId: a.id, expected: scheduledEnd.body.revision })
  assert.equal(open.status, 200)
  assert.equal((await cart.cartView(owner)).lines[0].issue, '')
  assert((await checkout.previewStoreCheckout(command(a.id))).ok)
  assert.equal(await db.walletTx.count({ where: { orderId: paid.data.orderId, type: 'PURCHASE' } }), 1)
  assert.equal((await db.order.findUniqueOrThrow({ where: { id: paid.data.orderId } })).totalMinor, 2500n)
  console.log('Targeted pause commands, fresh checkout gate, lock serialization and original payment passed')
}

async function cleanup() {
  const userId = { in: users }
  const orderId = { in: (await db.order.findMany({ where: { userId }, select: { id: true } })).map(row => row.id) }
  for (const model of ['fulfillmentJob','walletTx','payment','invoice','inventoryReservation','orderEvent','productDelivery','orderLine']) await db[model].deleteMany({ where: { orderId } })
  await db.order.deleteMany({ where: { id: orderId } })
  await db.cart.deleteMany({ where: { userId } })
  await db.product.deleteMany({ where: { id: { in: products } } })
  await db.userNotification.deleteMany({ where: { userId } })
  await db.auditLog.deleteMany({ where: { actorUserId: userId } })
  await db.walletAccount.deleteMany({ where: { userId } })
  await db.user.deleteMany({ where: { id: userId } })
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try { await cleanup() } finally {
    try {
      for (const [key, row] of settings) {
        if (row) await db.setting.updateMany({ where: { key }, data: { value: row.value } })
        else await db.setting.deleteMany({ where: { key } })
      }
    } finally { await db.$disconnect() }
  }
})
