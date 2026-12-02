const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const sourceLoader = require('./connected-source-loader.cjs')

const database = new URL(process.env.DATABASE_URL)
assert.match(database.protocol, /^postgres(?:ql)?:$/)
assert.match(database.pathname, /test|check/i, 'use a disposable PostgreSQL database')
if (process.getuid) assert.notEqual(process.getuid(), 0, 'use a non-root database user')
process.env.STORE_DELIVERY_KEY ||= 'b'.repeat(64)

const db = new PrismaClient()
const stamp = `store-workspace-${randomUUID()}`
const ids = { users: [], orders: [], products: [], roles: [] }
const load = sourceLoader({
  '@/platform/database/prisma': { db },
  'next-auth/jwt': { getToken: async ({ req }) => {
    const uid = req.headers.get('x-fixture-user')
    return uid ? { uid, authAt: Date.now() } : null
  } },
})
const actions = load('src/app/api/store/orders/[id]/actions/route.ts').GET
const report = load('src/app/api/store/orders/[id]/completion-report/route.ts').GET
const ask = load('src/app/api/admin/store/orders/[id]/expert-ticket/route.ts').POST
const answer = load('src/app/api/store/orders/[id]/conversation/route.ts').POST
const secure = load('src/modules/store/server/http/secure-requests.ts')
const services = load('src/modules/store/server/http/order-services.ts')
const { completeOrderLine } = load('src/modules/store/server/line-delivery.ts')
const { customerOrders } = load('src/modules/store/server/orders.ts')
const base = 'http://localhost'

function request(user, body) {
  return new NextRequest(`${base}/api/store/orders`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(user ? { 'x-fixture-user': String(user.id) } : {}),
      ...(body === undefined ? {} : { origin: base, 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}
const invoke = (handler, order, user, body) => handler(request(user, body), { params: Promise.resolve({ id: String(order.id) }) })

async function user(name, permission) {
  const role = permission ? await db.role.create({ data: { name: `${stamp}-${name}`, permissions: permission } }) : null
  if (role) ids.roles.push(role.id)
  const row = await db.user.create({ data: {
    name, email: `${stamp}-${name}@example.invalid`, passwordHash: 'fixture-only',
    status: 'ACTIVE', role: role ? 'ADMIN' : 'CUSTOMER', roleId: role?.id, totpEnabledAt: role ? new Date() : null,
  } })
  ids.users.push(row.id)
  return row
}

async function makeOrder(buyer, expert, product, lines = [{ kind: 'VIRTUAL', mode: 'MANUAL', name: product.name }]) {
  const order = await db.order.create({ data: {
    userId: buyer.id, productId: product.id, assigneeId: expert.id, status: 'PAID', totalAmount: 4000, totalMinor: 4000n, currency: 'IRT',
    invoice: { create: { number: `${stamp}-${randomUUID()}`, userId: buyer.id, status: 'PAID', paidAt: new Date(), total: 4000, totalMinor: 4000n, currency: 'IRT' } },
    productDelivery: { create: {} },
    lines: { create: lines.map((line, index) => ({ line: index, kind: line.kind, deliveryMode: line.mode, name: line.name, productId: product.id })) },
  }, include: { lines: { orderBy: { line: 'asc' } } } })
  ids.orders.push(order.id)
  return order
}

async function getActions(order, buyer) {
  const response = await invoke(actions, order, buyer)
  assert.equal(response.status, 200, await response.clone().text())
  assert.match(response.headers.get('cache-control'), /private, no-store/)
  return (await response.json()).actions
}

async function main() {
  const [buyer, stranger, expert, colleague] = await Promise.all([
    user('buyer'), user('stranger'), user('specialist', 'store.orders.handle'), user('colleague', 'orders.manage'),
  ])
  const product = await db.product.create({ data: { slug: stamp, name: 'خدمت نمونه', kind: 'VIRTUAL', digitalMode: 'MANUAL', price: 4000, priceMinor: 4000n, currency: 'IRT' } })
  ids.products.push(product.id)
  const order = await makeOrder(buyer, expert, product)
  assert.equal((await invoke(actions, order)).status, 401)
  assert.deepEqual(await getActions(order, buyer), [])

  const bogusThread = await db.ticket.create({ data: {
    userId: buyer.id, orderId: order.id, subject: 'Independent followup', status: 'PENDING',
    expertRequestKey: `store:unknown-${stamp}`,
    messages: { create: { userId: expert.id, fromAdmin: true, body: 'unrelated private ticket text' } },
  } })
  assert(bogusThread.id)
  assert.deepEqual(await getActions(order, buyer), [], 'only the exact canonical thread supplies a question')

  const question = await invoke(ask, order, expert, { purpose: 'detail', message: 'لطفاً طرح دلخواه را مشخص کنید', version: null })
  assert.equal(question.status, 200, await question.clone().text())
  const { ticket } = await question.json()
  const opened = await invoke(secure.POST_admin, order, expert, {
    action: 'request', requestKey: randomUUID(), label: 'نشانی خصوصی نمونه', kind: 'TEXT', minutes: 10,
  })
  assert.equal(opened.status, 201, await opened.clone().text())
  const { request: activeRequest } = await opened.json()
  assert.deepEqual(await getActions(order, buyer), [{ kind: 'secure', count: 1 }, { kind: 'conversation', ticketId: ticket.id }])
  assert.deepEqual(await getActions(order, stranger), [])
  assert.deepEqual(await getActions(order, colleague), [], 'staff cannot use this buyer endpoint to read another person’s actions')
  const history = await customerOrders(buyer.id, 'action')
  assert.deepEqual(history.orders.map(row => [row.id, row.needsAction]), [[order.id, true]])
  assert.equal(history.counts.action, 1)
  assert(!JSON.stringify(await getActions(order, buyer)).includes('خصوصی'))

  assert.equal((await invoke(answer, order, buyer, { message: 'طرح پایه برای من مناسب است', version: ticket.version })).status, 200)
  assert.deepEqual(await getActions(order, buyer), [{ kind: 'secure', count: 1 }])
  assert.equal((await invoke(secure.POST_customer, order, buyer, { id: activeRequest.id, value: 'synthetic input only' })).status, 200)
  assert.deepEqual(await getActions(order, buyer), [], 'an answered secure request is staff work')

  for (const [requestedById, push] of [[expert.id, -1000], [colleague.id, 60000]]) {
    await db.orderSecureRequest.create({ data: { orderId: order.id, requestedById, requestKey: randomUUID(), label: 'irrelevant', kind: 'TEXT', expiresAt: new Date(Date.now() + push) } })
  }
  assert.deepEqual(await getActions(order, buyer), [], 'expired or reassigned secure work must not be surfaced')

  const offered = await invoke(services.adminOrderServices, order, expert, { action: 'offer', amount: '1000', title: 'بخش تکمیلی', description: 'افزودن تنظیمات تکمیلی', expiresAt: new Date(Date.now() + 3600000).toISOString() })
  assert.equal(offered.status, 200, await offered.clone().text())
  const { charges: [charge] } = await offered.json()
  assert.deepEqual(await getActions(order, buyer), [{ kind: 'charge', count: 1 }], 'a charge offer does not manufacture a separate question')
  const accepted = await invoke(services.customerOrderServices, order, buyer, { action: 'accept', chargeId: charge.id, version: charge.version })
  assert.equal(accepted.status, 200, await accepted.clone().text())
  const { charges: [acceptedCharge] } = await accepted.json()
  const acceptedRow = await db.orderServiceCharge.findUniqueOrThrow({ where: { id: charge.id } })
  ids.orders.push(acceptedRow.childOrderId)
  assert.deepEqual(await getActions(order, buyer), [{ kind: 'payment', invoiceNumber: acceptedCharge.invoiceUrl.split('/').at(-1) }])
  const invoice = await db.invoice.findUniqueOrThrow({ where: { orderId: acceptedRow.childOrderId } })
  await db.invoice.updateMany({ where: { id: invoice.id, status: 'UNPAID' }, data: { status: 'VOID' } })
  assert.deepEqual(await getActions(order, buyer), [], 'a void invoice is not payable')
  assert.equal((await customerOrders(buyer.id, 'action')).counts.action, 0)

  const toReport = await makeOrder(buyer, expert, product, [
    { kind: 'PHYSICAL', mode: 'PHYSICAL', name: 'Physical lines are excluded' },
    { kind: 'VIRTUAL', mode: 'MANUAL', name: 'خدمت آزمایشی <img src=x>' },
    { kind: 'VIRTUAL', mode: 'MANUAL', name: 'Pending lines are excluded' },
  ])
  assert.equal((await invoke(report, toReport, buyer)).status, 404)
  const line = toReport.lines[1]
  await completeOrderLine(request(expert), expert, toReport.id, line.id, {
    requestKey: randomUUID(), version: 0,
    details: { items: [{ label: 'Password', value: 'synthetic-report-secret', secret: true }], note: 'synthetic staff note must never reach report' },
  })
  assert.deepEqual(await getActions(toReport, buyer), [], 'completion notices do not request acknowledgment')

  assert.equal((await invoke(report, toReport)).status, 401)
  assert.equal((await invoke(report, toReport, stranger)).status, 404)
  assert.equal((await invoke(report, toReport, colleague)).status, 404)
  const download = await invoke(report, toReport, buyer)
  assert.equal(download.status, 200)
  assert.match(download.headers.get('cache-control'), /private, no-store/)
  assert.match(download.headers.get('content-disposition'), /^attachment; filename="mobocom-service-/)
  assert.equal(download.headers.get('x-content-type-options'), 'nosniff')
  assert.match(download.headers.get('content-security-policy'), /default-src 'none'/)
  const document = await download.text()
  assert.match(document, /<html lang="fa" dir="rtl">/)
  assert.match(document, /خدمت آزمایشی &lt;img src=x&gt;/)
  assert.match(document, /<time datetime="/)
  assert.doesNotMatch(document, /<img|<script|synthetic-report-secret|synthetic staff note|Physical lines are excluded|Pending lines are excluded/)
  assert(!document.includes('/api/'))
  await db.orderLineDelivery.updateMany({ where: { lineId: line.id, erasedAt: null }, data: { digitalDelivery: '', erasedAt: new Date() } })
  assert.equal((await invoke(report, toReport, buyer)).status, 404, 'erased delivery is omitted')
  console.log('Store buyer actions and completion report: own orders, live transitions, authenticated download and private redaction passed')
}

async function cleanup() {
  const orderId = { in: ids.orders }
  const userId = { in: ids.users }
  const notices = await db.userNotification.findMany({ where: { userId }, select: { id: true } })
  await db.backgroundJob.deleteMany({ where: { dedupeKey: { in: notices.flatMap(row => ['sms', 'email', 'push'].map(channel => `notification:${row.id}:${channel}`)) } } })
  await db.userNotification.deleteMany({ where: { userId } })
  await db.orderServiceCharge.deleteMany({ where: { orderId } })
  await db.ticketMessage.deleteMany({ where: { ticket: { orderId } } })
  await db.ticket.deleteMany({ where: { orderId } })
  await db.orderEvent.deleteMany({ where: { orderId } })
  await db.invoice.deleteMany({ where: { orderId } })
  await db.order.deleteMany({ where: { id: orderId } })
  await db.product.deleteMany({ where: { id: { in: ids.products } } })
  await db.auditLog.deleteMany({ where: { actorUserId: userId } })
  await db.user.deleteMany({ where: { id: userId } })
  await db.role.deleteMany({ where: { id: { in: ids.roles } } })
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try { await cleanup() } catch (error) { console.error('fixture cleanup:', error.message); process.exitCode = 1 }
  finally { await db.$disconnect() }
})
