const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const sourceLoader = require('./connected-source-loader.cjs')

assert.ok(process.env.DATABASE_URL, 'explicit disposable DATABASE_URL required; this check does not load .env')
const database = new URL(process.env.DATABASE_URL)
assert.match(database.protocol, /^postgres(?:ql)?:$/)
assert.match(database.pathname, /mobocom_pay_test_/i, 'disposable PostgreSQL database required')
if (process.getuid) assert.notEqual(process.getuid(), 0, 'run connected checks as a non-root user')
process.env.STORE_DELIVERY_KEY = '9c'.repeat(32)

const db = new PrismaClient()
const stamp = `mixed-secure-${randomUUID()}`
const ids = { users: [], roles: [], products: [], orders: [], lines: [], requests: [] }
const base = 'http://localhost'
const mocks = {
  '@/platform/database/prisma': { db },
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
  '@/extensions/server/modules': { moduleGuard: async () => null, isModuleEnabled: async key => key === 'store' },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }) },
  '@/platform/audit/server': { auditAdminStrict: async () => undefined, auditAdmin: async () => undefined },
}
const inboxLoader = sourceLoader(mocks)
const realInbox = inboxLoader('src/modules/notifications/server/inbox.ts').createInboxEvent
const load = sourceLoader({ ...mocks, '@/modules/notifications/server/inbox': { createInboxEvent: realInbox } })
const secure = load('src/modules/store/server/http/secure-requests.ts')
const conversation = load('src/modules/store/server/http/order-conversation.ts')
const lineDelivery = load('src/modules/store/server/http/line-delivery.ts')
const { orderConversationNoticeCurrent } = load('src/modules/store/server/order-conversation/notifications.ts')

async function user(name, permission = '') {
  const role = permission ? await db.role.create({ data: { name: `${stamp}-${name}`, permissions: permission } }) : null
  if (role) ids.roles.push(role.id)
  const row = await db.user.create({ data: { email: `${stamp}-${name}@example.invalid`, name, role: role ? 'ADMIN' : 'CUSTOMER', roleId: role?.id ?? null, passwordHash: 'synthetic-only', status: 'ACTIVE', totpEnabledAt: role ? new Date() : null } })
  ids.users.push(row.id)
  return row
}

function req(method, pathname, actor, body, origin = base) {
  const headers = { 'x-fixture-user': String(actor.id), ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(origin ? { origin } : {}) }
  return new NextRequest(`${base}${pathname}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
}
async function invoke(route, method, pathname, actor, body, params, origin = base) {
  const response = await route[method](req(method.slice(0, 3), pathname, actor, body, origin), { params: Promise.resolve(params) })
  return { status: response.status, data: await response.json() }
}

async function main() {
  const [buyer, holder, colleague] = await Promise.all([
    user('buyer'), user('holder', 'store.orders.handle'), user('colleague', 'store.orders.handle'),
  ])
  const [physical, manual] = await Promise.all([
    db.product.create({ data: { slug: `${stamp}-physical`, name: 'Synthetic shipped item', kind: 'PHYSICAL', price: 2500, priceMinor: 2500n } }),
    db.product.create({ data: { slug: `${stamp}-manual`, name: 'Synthetic manual service', kind: 'VIRTUAL', digitalMode: 'MANUAL', price: 2500, priceMinor: 2500n } }),
  ])
  ids.products.push(physical.id, manual.id)
  const order = await db.order.create({ data: {
    userId: buyer.id, productId: physical.id, assigneeId: holder.id, status: 'PAID', totalAmount: 7500, totalMinor: 7500n, currency: 'IRT',
    productDelivery: { create: { status: 'DELIVERED', deliveredAt: new Date() } },
    invoice: { create: { number: `${stamp}-invoice`, userId: buyer.id, status: 'PAID', paidAt: new Date(), total: 7500, totalMinor: 7500n, currency: 'IRT', kind: 'BILLING' } },
  } })
  ids.orders.push(order.id)
  await db.orderLine.createMany({ data: [
    { orderId: order.id, line: 0, productId: physical.id, name: physical.name, kind: 'PHYSICAL', deliveryMode: 'PHYSICAL', quantity: 1, unitPriceMinor: 2500n, totalMinor: 2500n, currency: 'IRT' },
    { orderId: order.id, line: 1, productId: manual.id, name: manual.name, kind: 'VIRTUAL', deliveryMode: 'MANUAL', quantity: 1, unitPriceMinor: 2500n, totalMinor: 2500n, currency: 'IRT' },
    { orderId: order.id, line: 2, productId: manual.id, name: `${manual.name} sibling`, kind: 'VIRTUAL', deliveryMode: 'MANUAL', quantity: 1, unitPriceMinor: 2500n, totalMinor: 2500n, currency: 'IRT' },
  ] })
  const lines = await db.orderLine.findMany({ where: { orderId: order.id }, orderBy: { line: 'asc' } })
  ids.lines.push(...lines.map(line => line.id))
  const [physicalLine, manualLine, siblingManualLine] = lines
  const securePath = `/api/store/orders/${order.id}/secure-requests`
  const adminPath = `/api/admin/store/orders/${order.id}/secure-requests`
  const context = { id: String(order.id) }
  const buyerGet = actor => invoke(secure, 'GET_customer', securePath, actor, undefined, context)
  const buyerPost = (actor, body, origin = base) => invoke(secure, 'POST_customer', securePath, actor, body, context, origin)
  const holderGet = actor => invoke(secure, 'GET_admin', adminPath, actor, undefined, context)
  const holderPost = (actor, body, origin = base) => invoke(secure, 'POST_admin', adminPath, actor, body, context, origin)

  // The actual buyer conversation write remains reachable after physical delivery.
  const conversationPath = `/api/store/orders/${order.id}/conversation`
  const message = await invoke(conversation, 'customerConversation', conversationPath, buyer, { version: null, message: 'برای راه‌اندازی چه اطلاعاتی نیاز دارید؟' }, context)
  assert.equal(message.status, 200, 'mixed buyer conversation remains writable while virtual work is open')

  assert.equal((await holderGet(colleague)).status, 403, 'other staff cannot read the current holder request queue')
  assert.equal((await holderPost(colleague, { action: 'request', requestKey: randomUUID(), label: 'Login code', kind: 'CODE' })).status, 403, 'other staff cannot request buyer secrets')
  assert.equal((await holderPost(holder, { action: 'request', requestKey: randomUUID(), label: 'Login code', kind: 'CODE' }, '')).status, 403, 'staff secure writes require Origin')
  assert.equal((await buyerPost(buyer, { id: 1, value: 'no-origin' }, '')).status, 403, 'buyer secure writes require Origin')
  assert.equal((await buyerGet(colleague)).status, 404, 'staff identity is not treated as order buyer')

  const firstKey = randomUUID()
  const requested = await holderPost(holder, { action: 'request', requestKey: firstKey, label: 'ورود دومرحله‌ای', kind: 'CODE' })
  assert.equal(requested.status, 201)
  const firstId = requested.data.request.id
  ids.requests.push(firstId)
  const requestNotice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: `store-secure:${firstId}:request` } })
  assert.equal(requestNotice.userId, buyer.id)
  assert.equal(await orderConversationNoticeCurrent(requestNotice), true, 'delayed request notice is current while the mixed manual line is open')
  assert.equal(JSON.stringify(requestNotice).includes('ورود دومرحله‌ای'), false, 'notification does not repeat the requested secret label')
  const notificationJobs = await db.backgroundJob.findMany({ where: { dedupeKey: { startsWith: `notification:${requestNotice.id}:` } }, select: { id: true, dedupeKey: true } })
  assert.ok(notificationJobs.length > 0, 'durable inbox event queues channels; this test never runs external delivery')
  assert.equal(JSON.stringify(requested.data).includes('encryptedValue'), false, 'secure request DTO omits ciphertext')

  assert.equal((await buyerPost(colleague, { id: firstId, value: 'foreign' })).status, 404, 'only the exact buyer can answer')
  const fixtureAnswer = 'MIXED-2FA-739201'
  const answered = await buyerPost(buyer, { id: firstId, value: fixtureAnswer })
  assert.equal(answered.status, 200)
  assert.equal(JSON.stringify(answered.data).includes(fixtureAnswer), false, 'buyer receives no echo of the secret')
  const answerNotice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: `store-secure:${firstId}:answer` } })
  assert.equal(answerNotice.userId, holder.id)
  assert.equal(await orderConversationNoticeCurrent(requestNotice), false, 'request notice is stale after buyer response')
  assert.equal(await orderConversationNoticeCurrent(answerNotice), true, 'delayed holder notice is current while the answer remains available')

  const consumed = await holderPost(holder, { action: 'consume', id: firstId })
  assert.equal(consumed.status, 200)
  assert.equal(consumed.data.value, fixtureAnswer)
  const consumedRow = await db.orderSecureRequest.findUniqueOrThrow({ where: { id: firstId } })
  assert.equal(consumedRow.status, 'CONSUMED')
  assert.equal(consumedRow.encryptedValue, '', 'consume wipes ciphertext')
  assert.equal(await orderConversationNoticeCurrent(answerNotice), false, 'queued holder notice is suppressed after one-time consumption')
  assert.equal((await holderPost(holder, { action: 'consume', id: firstId })).status, 409, 'consumed answer cannot be read twice')

  const secondRequest = await holderPost(holder, { action: 'request', requestKey: randomUUID(), label: 'نام کاربری', kind: 'TEXT' })
  assert.equal(secondRequest.status, 201)
  const secondId = secondRequest.data.request.id
  ids.requests.push(secondId)
  const secondNotice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: `store-secure:${secondId}:request` } })

  const legacyComplete = await invoke(conversation, 'POST_complete', `/api/store/orders/${order.id}/conversation/complete`, holder, { requestKey: randomUUID(), version: null, details: { items: [{ label: 'Account', value: 'legacy-global-completion', secret: true }] } }, context)
  assert.equal(legacyComplete.status, 409, 'legacy order-wide completion is refused for a mixed order')
  assert.ok(typeof legacyComplete.data.error === 'string' && legacyComplete.data.error.length > 10, 'rejection explains the required completion path')
  assert.equal((await db.productDelivery.findUniqueOrThrow({ where: { orderId: order.id } })).status, 'DELIVERED', 'rejected legacy completion does not rewrite physical state')

  const manualContext = { id: String(order.id), lineId: String(manualLine.id) }
  const lineComplete = await invoke(lineDelivery, 'POST_admin', `/api/admin/store/orders/${order.id}/lines/${manualLine.id}`, holder, {
    requestKey: randomUUID(), version: 0, details: { items: [{ label: 'Account', value: 'fixture-account', secret: false }], note: 'Fixture delivery' },
  }, manualContext)
  assert.equal(lineComplete.status, 200, 'assigned holder completes only the virtual line')
  assert.equal((await db.orderSecureRequest.findUniqueOrThrow({ where: { id: secondId } })).status, 'OPEN', 'a sibling manual line keeps the order-level secure request active')
  assert.equal(await orderConversationNoticeCurrent(secondNotice), true, 'delayed request remains current while sibling manual work is pending')
  const siblingContext = { id: String(order.id), lineId: String(siblingManualLine.id) }
  const siblingComplete = await invoke(lineDelivery, 'POST_admin', `/api/admin/store/orders/${order.id}/lines/${siblingManualLine.id}`, holder, {
    requestKey: randomUUID(), version: 0, details: { items: [{ label: 'Account', value: 'sibling-fixture-account', secret: false }], note: 'Sibling fixture delivery' },
  }, siblingContext)
  assert.equal(siblingComplete.status, 200, 'second manual line can complete independently')
  const cancelled = await db.orderSecureRequest.findUniqueOrThrow({ where: { id: secondId } })
  assert.equal(cancelled.status, 'CANCELLED', 'final manual line completion closes outstanding secure requests')
  assert.equal(cancelled.encryptedValue, '', 'final line completion clears any outstanding ciphertext')
  assert.equal(await orderConversationNoticeCurrent(secondNotice), false, 'delayed request notice is suppressed after line completion')
  assert.equal((await db.orderLineDelivery.count({ where: { orderId: order.id } })), 2, 'both independent manual lines receive their own completion')
  assert.equal((await db.orderLine.findUniqueOrThrow({ where: { id: physicalLine.id } })).deliveryMode, 'PHYSICAL')
  console.log('store-mixed-secure: delivered physical parent, buyer conversation, holder-only secure answer, current notices, line completion and legacy-completion rejection passed')
}

async function cleanup() {
  const noticeKeys = [
    ...ids.requests.flatMap(id => [`store-secure:${id}:request`, `store-secure:${id}:answer`]),
    ...ids.orders.map(id => `store-order:${id}:customer:`),
    ...ids.lines.map(id => `store-line:${id}:delivered`),
  ]
  const notices = await db.userNotification.findMany({ where: { OR: noticeKeys.map(key => key.endsWith(':') ? { dedupeKey: { startsWith: key } } : { dedupeKey: key }) }, select: { id: true } })
  const notificationIds = notices.map(row => row.id)
  if (notificationIds.length) await db.backgroundJob.deleteMany({ where: { dedupeKey: { in: notificationIds.flatMap(id => ['sms', 'email', 'push'].map(channel => `notification:${id}:${channel}`)) } } })
  const tickets = await db.ticket.findMany({ where: { orderId: { in: ids.orders } }, select: { id: true } })
  await db.ticketMessage.deleteMany({ where: { ticketId: { in: tickets.map(row => row.id) } } })
  await db.ticket.deleteMany({ where: { id: { in: tickets.map(row => row.id) } } })
  await db.orderSecureRequest.deleteMany({ where: { orderId: { in: ids.orders } } })
  await db.orderLineDelivery.deleteMany({ where: { orderId: { in: ids.orders } } })
  await db.orderEvent.deleteMany({ where: { orderId: { in: ids.orders } } })
  await db.userNotification.deleteMany({ where: { id: { in: notificationIds } } })
  await db.invoice.deleteMany({ where: { orderId: { in: ids.orders } } })
  await db.order.deleteMany({ where: { id: { in: ids.orders } } })
  await db.product.deleteMany({ where: { id: { in: ids.products } } })
  await db.user.deleteMany({ where: { id: { in: ids.users } } })
  await db.role.deleteMany({ where: { id: { in: ids.roles } } })
}

main().catch(error => { console.error(error); process.exitCode = 1 })
  .finally(async () => { try { await cleanup() } catch (error) { console.error(error); process.exitCode = 1 } finally { await db.$disconnect() } })
