const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)

const db = new PrismaClient()
const base = 'http://localhost'
const stamp = `store-funnel-${randomUUID()}`
const mobile = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'
const desktop = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36'
const users = [], products = [], settings = new Map(), roles = []
const modules = { analytics: true, store: true }
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: fn => fn },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
  '@/extensions/server/modules': {
    isModuleEnabled: async id => modules[id] !== false,
    moduleGuard: async id => modules[id] === false ? new Response(null, { status: 404 }) : null,
  },
  '@/extensions/server/runtime': { emitExtensionEvent: async () => {} },
})
const analytics = load('src/modules/analytics/server/http/routes.ts')
const { pruneAnalytics } = load('src/modules/analytics/server/collect.ts')
const { storeFunnelDimension } = load('src/modules/analytics/domain/store-funnel.ts')
const { storeFunnelReport } = load('src/modules/analytics/server/store-funnel-report.ts')
const { tehranDay, lastDays } = load('src/shared/time/day.ts')
const cart = load('src/modules/store/server/http/routes.ts')
const review = load('src/modules/store/server/http/checkout-review.ts')
const checkout = load('src/modules/checkout/server/http/checkout/route.ts')

function request(path, { user, body, agent = mobile, key } = {}) {
  const headers = { host: 'localhost', origin: base, 'content-type': 'application/json', 'user-agent': agent }
  if (user) headers['x-fixture-user'] = String(user.id)
  if (key) headers['idempotency-key'] = key
  return new NextRequest(base + path, { method: body === undefined ? 'GET' : 'POST', headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
}
async function set(key, value) {
  settings.set(key, await db.setting.findUnique({ where: { key } }))
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
}
async function fixtureUser(name, role = 'CUSTOMER', permissions) {
  let roleId
  if (permissions) {
    const row = await db.role.create({ data: { name: stamp + '-' + name, permissions } })
    roleId = row.id
    roles.push(roleId)
  }
  const row = await db.user.create({ data: {
    email: `${stamp}-${name}@example.invalid`, passwordHash: 'synthetic', name, role, roleId,
    totpEnabledAt: role === 'ADMIN' ? new Date() : null, smsAlerts: false, emailAlerts: false, pushAlerts: false,
  } })
  users.push(row.id)
  return row
}
async function fixtureProduct(name, extra = {}) {
  const row = await db.product.create({ data: {
    slug: stamp + '-' + name, name: stamp + ' ' + name, kind: 'VIRTUAL', digitalMode: 'MANUAL',
    stock: -1, active: true, approval: 'APPROVED', price: 2500, priceMinor: 2500n, currency: 'IRT', ...extra,
  } })
  products.push(row.id)
  return row
}
async function success(response, status = 200) {
  assert.equal(response.status, status, await response.clone().text())
  return status === 204 ? undefined : response.json()
}
async function stage(day, product, stage, device) {
  return (await db.analyticsDimension.findUnique({
    where: { day_dim_value: { day, dim: storeFunnelDimension(stage, device), value: String(product.id) } },
  }))?.count || 0
}

async function main() {
  await set('storeEnabled', 'true')
  await set('store.delivery.v1', JSON.stringify({ enabled: false }))
  await set('shipping.carriers.v1', JSON.stringify({ enabled: false }))
  await set('store.merchandising.v1', JSON.stringify({ independentAccountsEnabled: true }))
  const buyer = await fixtureUser('buyer')
  const analyst = await fixtureUser('analyst', 'ADMIN', 'analytics.view')
  const overviewOnly = await fixtureUser('overview', 'ADMIN', 'dashboard.view')
  await db.walletAccount.create({ data: { userId: buyer.id, currency: 'IRR', balanceMinor: 100000n } })
  const A = await fixtureProduct('Alpha', { orderFields: JSON.stringify([{ key: 'account', label: 'Synthetic account', kind: 'secret', required: true }]) })
  const B = await fixtureProduct('Beta')
  const hidden = await fixtureProduct('Hidden', { active: false })
  const day = tehranDay()
  const view = (product, agent = mobile) => analytics.POST_collect(request('/api/analytics/collect', { agent, body: { p: `/products/${product.slug}` } }))
  await success(await view(A), 204)
  await success(await view(A, desktop), 204)
  await success(await view(B, 'Googlebot'), 204)
  await success(await view(hidden), 204)
  modules.store = false
  await success(await view(B), 204)
  modules.store = true
  modules.analytics = false
  await success(await view(B), 204)
  modules.analytics = true
  assert.equal(await stage(day, A, 'view', 'mobile'), 1)
  assert.equal(await stage(day, A, 'view', 'desktop'), 1)
  assert.equal(await stage(day, B, 'view', 'mobile'), 0)
  assert.equal(await stage(day, hidden, 'view', 'mobile'), 0)

  const add = body => cart.POST_cart(request('/api/cart', { user: buyer, body }))
  const account = { productId: A.id, inputs: { account: 'synthetic-secret-report-canary' }, separateAccount: true, requestKey: randomUUID() }
  await success(await add(account))
  await success(await add(account))
  await success(await add({ ...account, requestKey: randomUUID() }))
  await success(await add({ productId: B.id }))
  assert((await add({ productId: hidden.id })).status >= 400)
  assert.equal(await stage(day, A, 'cart', 'mobile'), 2)
  assert.equal(await stage(day, B, 'cart', 'mobile'), 1)

  const reviewResponse = await success(await review.POST_review(request('/api/store/checkout-review', { user: buyer, body: { payWith: 'wallet' } })))
  assert.equal(await stage(day, A, 'review', 'mobile'), 1, 'one review event per product even for two independent account rows')
  assert.equal(await stage(day, B, 'review', 'mobile'), 1)
  const query = '/api/admin/analytics?days=7&funnel=1'
  assert.equal((await analytics.GET_admin(request(query))).status, 403)
  assert.equal((await analytics.GET_admin(request(query, { user: overviewOnly }))).status, 403)
  assert.equal((await success(await analytics.GET_admin(request('/api/admin/analytics?days=7', { user: overviewOnly })))).canViewStoreFunnel, false)
  modules.store = false
  assert.equal((await analytics.GET_admin(request(query, { user: analyst }))).status, 404)
  modules.store = true
  assert.equal((await analytics.GET_admin(request(query + '&device=bad', { user: analyst }))).status, 400)

  const orderPayload = { payWith: 'wallet', expectedReview: reviewResponse.review.fingerprint, checkoutCampaign: 'newsletter:summer-promo' }
  const key = randomUUID()
  const placed = await success(await cart.POST_cartCheckout(request('/api/cart/checkout', { user: buyer, body: orderPayload, key })))
  assert.equal(placed.paid, true)
  const replay = await success(await cart.POST_cartCheckout(request('/api/cart/checkout', { user: buyer, body: { ...orderPayload, checkoutCampaign: 'telegram:other-promo' }, key, agent: desktop })))
  assert.equal(replay.orderId, placed.orderId)
  assert.equal(await db.walletTx.count({ where: { orderId: placed.orderId, type: 'PURCHASE' } }), 1)
  const original = await db.order.findUniqueOrThrow({ where: { id: placed.orderId } })
  assert.equal(original.checkoutDevice, 'mobile')
  assert.equal(original.checkoutCampaign, orderPayload.checkoutCampaign)
  modules.analytics = false
  const offOrder = await success(await checkout.POST(request('/api/checkout', {
    user: buyer, body: { productId: B.id, payWith: 'wallet', checkoutDevice: 'tablet', checkoutCampaign: 'telegram:other-promo' }, key: randomUUID(), agent: desktop,
  })))
  const withoutAnalytics = await db.order.findUniqueOrThrow({ where: { id: offOrder.orderId } })
  assert.equal(withoutAnalytics.checkoutDevice, null)
  assert.equal(withoutAnalytics.checkoutCampaign, null)
  modules.analytics = true

  const firstDay = new Date(`${lastDays(7)[0]}T00:00:00+03:30`)
  const olderDay = new Date(firstDay.getTime() - 1)
  const counter = await db.order.create({ data: {
    userId: buyer.id, createdById: analyst.id, saleSource: 'COUNTER', productId: A.id,
    status: 'PAID', totalAmount: 0, totalMinor: 0n, currency: 'IRT',
  } })
  const legacy = [
    { number: stamp + '-lower-bound', userId: buyer.id, productId: A.id, status: 'PAID', paidAt: firstDay },
    { number: stamp + '-outside', userId: buyer.id, productId: A.id, status: 'PAID', paidAt: olderDay },
    { number: stamp + '-counter', userId: buyer.id, productId: A.id, status: 'PAID', paidAt: firstDay, saleSource: 'COUNTER', orderId: counter.id },
    { number: stamp + '-unpaid', userId: buyer.id, productId: A.id, status: 'UNPAID', paidAt: null },
    { number: stamp + '-non-store', userId: buyer.id, status: 'PAID', paidAt: firstDay },
  ]
  for (const data of legacy) await db.invoice.create({ data })
  const report = async (device, search = stamp) => {
    const response = await analytics.GET_admin(request(query + '&' + new URLSearchParams({ device, q: search }), { user: analyst }))
    const data = await success(response)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    return data.products
  }
  const newStages = { variants: 0, addresses: 0, shippingChoices: 0 }
  assert.deepEqual(await report('mobile'), [
    { productId: A.id, name: A.name, views: 1, cartAdds: 2, reviews: 1, paidInvoices: 1, ...newStages },
    { productId: B.id, name: B.name, views: 0, cartAdds: 1, reviews: 1, paidInvoices: 1, ...newStages },
  ])
  assert.deepEqual(await report('desktop'), [{ productId: A.id, name: A.name, views: 1, cartAdds: 0, reviews: 0, paidInvoices: 0, ...newStages }])
  assert.deepEqual((await report('unknown')).map(row => [row.productId, row.paidInvoices]), [[A.id, 1], [B.id, 1]])
  assert.equal((await report('all', stamp + ' ALPHA')).length, 1)
  assert.equal((await report('all', '%%')).length, 0)
  const ranked = await storeFunnelReport(7, { query: stamp, device: 'mobile', page: 1, rank: 'paidInvoices' })
  assert.deepEqual(ranked.totals, { products: 2, views: 1, cartAdds: 3, reviews: 2, paidInvoices: 2, ...newStages })
  assert.match(ranked.publicLinks[A.id], /^\/products\//)
  const next = await storeFunnelReport(7, { query: stamp, device: 'mobile', page: 2, rank: 'paidInvoices' })
  assert.deepEqual(next.products, [])
  assert.deepEqual(next.totals, ranked.totals)
  const csv = await analytics.GET_admin(request('/api/admin/analytics?funnel=csv&days=7&device=mobile&q=' + stamp, { user: analyst }))
  assert.match(csv.headers.get('content-type'), /text\/csv/)
  assert.match(await csv.text(), /product_invoice_pairs/)
  assert(!JSON.stringify(await report('all')).includes('synthetic-secret-report-canary'))

  const retention = await db.order.create({ data: {
    userId: buyer.id, productId: A.id, totalAmount: 0, totalMinor: 0n, currency: 'IRT',
    createdAt: new Date(Date.now() - 401 * 86400000), checkoutDevice: 'tablet',
  } })
  await pruneAnalytics()
  const cleared = await db.order.findUniqueOrThrow({ where: { id: retention.id } })
  assert.equal(cleared.checkoutDevice, null)
  assert.equal(cleared.updatedAt.getTime(), retention.updatedAt.getTime())
  assert.equal(cleared.status, retention.status)
  assert.equal((await storeFunnelReport(7, { query: stamp, device: 'mobile', page: 1 })).hasMore, false)
  console.log('Store funnel: real collection/cart/review/paid replay, distinct invoice products, device filters, date/channel/authority and cleanup passed')
}

async function cleanup() {
  const userId = { in: users }
  const orders = await db.order.findMany({ where: { userId }, select: { id: true } })
  const orderId = { in: orders.map(row => row.id) }
  for (const model of ['fulfillmentJob', 'walletTx', 'payment', 'inventoryReservation', 'orderEvent', 'productDelivery', 'orderLine']) await db[model].deleteMany({ where: { orderId } })
  await db.invoice.deleteMany({ where: { userId } })
  await db.order.deleteMany({ where: { id: orderId } })
  await db.cart.deleteMany({ where: { userId } })
  await db.userNotification.deleteMany({ where: { userId } })
  await db.auditLog.deleteMany({ where: { actorUserId: userId } })
  await db.walletAccount.deleteMany({ where: { userId } })
  await db.user.deleteMany({ where: { id: userId } })
  await db.role.deleteMany({ where: { id: { in: roles } } })
  await db.analyticsDaily.deleteMany({ where: { path: { startsWith: '/products/' + stamp } } })
  await db.analyticsDimension.deleteMany({ where: { OR: [
    { dim: { startsWith: 'store-funnel-products:' }, value: { in: products.map(String) } },
    { dim: 'landing', value: { startsWith: '/products/' + stamp } },
  ] } })
  await db.product.deleteMany({ where: { id: { in: products } } })
  for (const [key, row] of settings) {
    if (row) await db.setting.updateMany({ where: { key }, data: { value: row.value } })
    else await db.setting.deleteMany({ where: { key } })
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try { await cleanup() } finally { await db.$disconnect() }
})
