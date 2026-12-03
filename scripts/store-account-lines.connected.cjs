const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
process.env.STORE_DELIVERY_KEY ||= 'a'.repeat(64)
const db = new PrismaClient()
const stamp = `account-lines-${randomUUID()}`
const users = [], products = [], tokens = [], settings = new Map()
const base = 'http://localhost'
const accountSetting = 'store.merchandising.v1'
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: fn => fn },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
  '@/extensions/server/modules': { isModuleEnabled: async () => true, moduleGuard: async () => null },
  '@/extensions/server/runtime': { emitExtensionEvent: async () => {} },
})
const cart = load('src/modules/store/server/cart.ts')
const checkout = load('src/modules/checkout/server/checkout.ts')
const secure = load('src/modules/store/server/http/secure-requests.ts')
const delivery = load('src/modules/store/server/line-delivery.ts')
const library = load('src/modules/store/server/virtual-purchases.ts')
const { openAnswers } = load('src/modules/store/server/order-inputs.ts')

const request = (user, body, origin = true) => new NextRequest(`${base}/api/store/orders`, {
  method: body ? 'POST' : 'GET',
  headers: { 'x-fixture-user': String(user.id), ...(origin ? { Origin: base } : {}), 'content-type': 'application/json' },
  ...(body ? { body: JSON.stringify(body) } : {}),
})
async function set(key, value) {
  if (!settings.has(key)) settings.set(key, await db.setting.findUnique({ where: { key } }))
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
}
async function user(name, role = 'CUSTOMER') {
  const row = await db.user.create({ data: {
    email: `${stamp}-${name}@example.invalid`, passwordHash: 'synthetic-only', status: 'ACTIVE', role,
    smsAlerts: false, emailAlerts: false, pushAlerts: false, ...(role === 'ADMIN' ? { totpEnabledAt: new Date() } : {}),
  } })
  users.push(row.id)
  return row
}
async function product(name, kind = 'VIRTUAL') {
  const row = await db.product.create({ data: {
    slug: `${stamp}-${name}`, name: `Synthetic account service ${name}`, kind, digitalMode: 'MANUAL',
    active: true, approval: 'APPROVED', price: 2500, priceMinor: 2500n, currency: 'IRT', stock: -1, maxPerOrder: 3,
    orderFields: JSON.stringify([{ key: 'account', label: 'Login', kind: 'email', required: true }, { key: 'password', label: 'Password', kind: 'secret', required: true }]),
  } })
  products.push(row.id)
  return row
}
const status = async (res, code) => {
  const body = await res.json()
  assert.equal(res.status, code, body.code || body.error)
  return body
}

async function main() {
  const buyer = await user('buyer'), foreign = await user('foreign'), staff = await user('staff', 'ADMIN')
  const item = await product('manual'), physical = await product('physical', 'PHYSICAL')
  const owner = { userId: buyer.id, token: null }, guest = { userId: null, token: randomUUID() }
  tokens.push(guest.token)
  const payload = (name, productId = item.id) => ({
    productId, quantity: 1, separateAccount: true, requestKey: randomUUID(),
    inputs: { account: `${name}@example.invalid`, password: `synthetic-${name}-secret` },
  })
  const first = payload('first'), second = payload('second'), third = payload('third')
  await set('storeEnabled', 'true')
  await set('store.delivery.v1', JSON.stringify({ enabled: false }))
  await set('shipping.carriers.v1', JSON.stringify({ enabled: false }))
  await set(accountSetting, '{}')
  await assert.rejects(cart.addToCart(owner, first), { code: 'ACCOUNT_ORDERS_DISABLED' })
  await set(accountSetting, JSON.stringify({ independentAccountsEnabled: true }))
  await assert.rejects(cart.addToCart(owner, payload('parcel', physical.id)))
  await assert.rejects(cart.addToCart(owner, { ...first, inputs: {} }))
  const [a, replay] = await Promise.all([cart.addToCart(guest, first), cart.addToCart(guest, first)])
  assert.equal(a.token, replay.token)
  const guestCart = await cart.cartCheckoutLines(guest, true)
  assert.equal(guestCart.lines.length, 1)
  const unclaimed = { userId: buyer.id, lines: guestCart.lines, idempotencyKey: randomUUID(), siteUrl: base, payWith: 'wallet' }
  await db.walletAccount.create({ data: { userId: buyer.id, currency: 'IRR', balanceMinor: 100000n } })
  assert.equal((await checkout.previewStoreCheckout(unclaimed)).code, 'CART_CHANGED')
  const guestReview = await checkout.previewStoreCheckout(unclaimed, guest.token)
  assert(guestReview.ok, JSON.stringify(guestReview))
  assert.equal((await checkout.executeCheckout(unclaimed)).code, 'CART_CHANGED')
  assert.equal((await db.cart.findUniqueOrThrow({ where: { token: guest.token } })).userId, null)

  await cart.addToCart(owner, second)
  const mergedOwner = { ...owner, token: guest.token }
  let merged = await cart.cartCheckoutLines(mergedOwner)
  assert.deepEqual(merged.lines.map(row => row.accountKey), [second.requestKey, first.requestKey])
  assert.deepEqual(merged.view.lines.map(row => row.accountLabel), ['حساب ۱', 'حساب ۲'])
  assert(!JSON.stringify(merged.view).includes('synthetic-first-secret'))
  await assert.rejects(cart.addToCart(owner, { ...first, inputs: second.inputs }), { code: 'ACCOUNT_ADD_CHANGED' })
  const secondId = merged.lines[0].lineId
  await cart.updateCartLine(owner, secondId, 2)
  assert.equal((await cart.addToCart(owner, second)).quantity, 2, 'replay preserves intentional edits')
  await assert.rejects(cart.addToCart(owner, third), { code: 'QUANTITY_LIMIT' })
  assert.equal((await checkout.previewStoreCheckout({ ...unclaimed, userId: foreign.id, lines: merged.lines })).code, 'CART_CHANGED')
  assert.equal((await checkout.previewStoreCheckout({ ...unclaimed, lines: merged.lines })).code, 'CART_CHANGED', 'stale quantity rejected')
  await cart.updateCartLine(owner, secondId, 1)
  await set(accountSetting, '{}')
  assert.equal((await cart.addToCart(owner, first)).quantity, 1, 'disabling creation preserves replay and checkout')
  await assert.rejects(cart.addToCart(owner, third), { code: 'ACCOUNT_ORDERS_DISABLED' })
  merged = await cart.cartCheckoutLines(owner)
  const command = { ...unclaimed, lines: merged.lines, idempotencyKey: randomUUID() }
  const review = await checkout.previewStoreCheckout(command)
  assert(review.ok, JSON.stringify(review))
  assert.equal(review.data.total, 5000)
  assert.deepEqual(review.data.lines.map(row => row.accountLabel), ['حساب ۱', 'حساب ۲'])
  assert(!JSON.stringify(review).includes('synthetic-second-secret'))
  assert.equal(await db.order.count({ where: { userId: buyer.id } }), 0)
  const placed = await checkout.executeCheckout({ ...command, expectedReview: review.data.fingerprint })
  assert(placed.ok && placed.data.paid, JSON.stringify(placed))
  const orderId = placed.data.orderId
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { invoice: true, lines: { orderBy: { line: 'asc' } } } })
  assert.equal(order.totalMinor, 5000n)
  assert.equal(order.invoice.walletAppliedMinor, 5000n)
  assert.equal((await checkout.executeCheckout(command)).data.orderId, orderId)
  assert.equal(await db.walletTx.count({ where: { orderId, type: 'PURCHASE' } }), 1)
  assert.deepEqual(order.lines.map(row => openAnswers(row.inputs).find(answer => answer.key === 'password').value), [second.inputs.password, first.inputs.password])
  assert(order.lines.every(row => !row.inputs.includes('synthetic-')))
  await db.order.updateMany({ where: { id: orderId, status: 'PAID', assigneeId: order.assigneeId }, data: { assigneeId: staff.id } })

  const context = { params: Promise.resolve({ id: String(orderId) }) }
  const draft = { action: 'request', label: 'Synthetic verification', kind: 'CODE', requestKey: randomUUID(), minutes: 5 }
  const open = (lineId, requestKey = randomUUID()) => ({ ...draft, lineId, requestKey })
  const staffView = await status(await secure.GET_admin(request(staff), context), 200)
  assert.equal(staffView.requiresLineSelection, true)
  assert.deepEqual(staffView.accountLines.map(row => row.lineId), order.lines.map(row => row.id))
  await status(await secure.POST_admin(request(staff, draft, false), context), 403)
  assert.equal((await status(await secure.POST_admin(request(staff, draft), context), 400)).code, 'SECURE_LINE_REQUIRED')
  const one = open(order.lines[0].id), two = open(order.lines[1].id)
  const r1 = (await status(await secure.POST_admin(request(staff, one), context), 201)).request
  assert.match(r1.lineLabel, /حساب ۱/)
  assert.equal((await status(await secure.POST_admin(request(staff, one), context), 200)).request.id, r1.id)
  await status(await secure.POST_admin(request(staff, open(two.lineId, one.requestKey)), context), 409)
  const r2 = (await status(await secure.POST_admin(request(staff, two), context), 201)).request
  await status(await secure.POST_customer(request(foreign, { id: r1.id, value: '000000' }), context), 404)
  await status(await secure.POST_customer(request(buyer, { id: r1.id, value: '123450' }), context), 200)
  await status(await secure.POST_customer(request(buyer, { id: r2.id, value: '123451' }), context), 200)
  const buyerView = await status(await secure.GET_customer(request(buyer), context), 200)
  assert(!JSON.stringify(buyerView).includes('123450'))
  const finish = (line, note) => delivery.completeOrderLine(request(staff), staff, orderId, line.id, { requestKey: randomUUID(), version: 0, details: { note } })
  await finish(order.lines[0], 'Synthetic first result')
  assert.deepEqual(await db.orderSecureRequest.findUnique({ where: { id: r1.id }, select: { status: true, encryptedValue: true } }), { status: 'CANCELLED', encryptedValue: '' })
  const other = await db.orderSecureRequest.findUniqueOrThrow({ where: { id: r2.id } })
  assert.equal(other.status, 'ANSWERED')
  assert(other.encryptedValue && !other.encryptedValue.includes('123451'))
  await status(await secure.POST_admin(request(staff, { action: 'consume', id: r1.id }), context), 409)
  assert.equal((await status(await secure.POST_admin(request(staff, { action: 'consume', id: r2.id }), context), 200)).value, '123451')
  await status(await secure.POST_admin(request(staff, { action: 'consume', id: r2.id }), context), 409)
  const partial = await delivery.customerOrderLineDeliveries(buyer.id, orderId, false)
  assert.equal(partial[0].status, 'DELIVERED')
  assert.notEqual(partial[1].status, 'DELIVERED')
  assert.deepEqual(await delivery.customerOrderLineDeliveries(foreign.id, orderId, true), [])
  await finish(order.lines[1], 'Synthetic second result')
  const done = await delivery.customerOrderLineDeliveries(buyer.id, orderId, true)
  assert.deepEqual(done.map(row => row.details.note), ['Synthetic first result', 'Synthetic second result'])
  assert.equal((await db.productDelivery.findUniqueOrThrow({ where: { orderId } })).status, 'DELIVERED')
  assert.deepEqual((await library.listVirtualPurchases(buyer.id)).items.map(row => row.accountLabel).sort(), ['حساب ۱', 'حساب ۲'])
  console.log('Independent Store accounts: replay, ownership, wallet, protected answers and per-account delivery passed')
}

async function cleanup() {
  const orders = await db.order.findMany({ where: { userId: { in: users } }, select: { id: true } })
  const orderId = { in: orders.map(row => row.id) }
  const userId = { in: users }
  const tickets = await db.ticket.findMany({ where: { orderId }, select: { id: true } })
  const ticketId = { in: tickets.map(row => row.id) }
  await db.ticketMessage.deleteMany({ where: { ticketId } })
  await db.ticket.deleteMany({ where: { id: ticketId } })
  const notices = await db.userNotification.findMany({ where: { userId }, select: { id: true, smsJobKey: true } })
  const jobs = notices.flatMap(row => ['sms', 'email', 'push'].map(channel => `notification:${row.id}:${channel}`).concat(row.smsJobKey || []))
  await db.backgroundJob.deleteMany({ where: { dedupeKey: { in: jobs } } })
  await db.userNotification.deleteMany({ where: { userId } })
  for (const model of ['fulfillmentJob', 'walletTx', 'payment', 'invoice', 'inventoryReservation', 'orderEvent', 'productDelivery', 'orderLine']) await db[model].deleteMany({ where: { orderId } })
  await db.order.deleteMany({ where: { id: orderId } })
  await db.cart.deleteMany({ where: { OR: [{ userId }, { token: { in: tokens } }] } })
  await db.product.deleteMany({ where: { id: { in: products } } })
  await db.auditLog.deleteMany({ where: { actorUserId: userId } })
  await db.walletAccount.deleteMany({ where: { userId } })
  await db.user.deleteMany({ where: { id: userId } })
}

async function restoreSettings() {
  for (const [key, row] of settings) {
    if (row) await db.setting.updateMany({ where: { key }, data: { value: row.value } })
    else await db.setting.deleteMany({ where: { key } })
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try { await cleanup() } finally {
    try { await restoreSettings() } finally { await db.$disconnect() }
  }
})
