const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const source = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const load = source({
  '@/platform/database/prisma': { db },
  '@/extensions/server/modules': { moduleGuard: async () => null, isModuleEnabled: async () => true },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }) },
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
})
const { GET_productCodes, POST_productCodes } = load('src/modules/store/server/http/routes.ts')
const { assignLine, buyerCodes } = load('src/modules/store/server/digital-codes.ts')
const { customerOrderLineDeliveries } = load('src/modules/store/server/line-delivery.ts')
const { encryptDigitalDelivery } = load('src/modules/catalog/server/digital-delivery.ts')
const stamp = 'code-batch-' + randomUUID()
const users = [], products = [], orders = []

async function user(role, suffix) {
  const row = await db.user.create({ data: { email: `${stamp}-${suffix}@example.invalid`, passwordHash: 'synthetic-only', role, status: 'ACTIVE',
    totpEnabledAt: role === 'ADMIN' ? new Date() : null, smsAlerts: false, emailAlerts: false, pushAlerts: false,
  } })
  users.push(row.id)
  return row.id
}

async function request(actor, productId, body, { origin = true, batch, beforeBatch } = {}) {
  const base = 'http://localhost:3000'
  const suffix = batch ? '?batch=' + batch : beforeBatch ? '?beforeBatch=' + beforeBatch : ''
  const req = new NextRequest(`${base}/api/admin/store/products/${productId}/codes${suffix}`, { method: body ? 'POST' : 'GET',
    headers: { 'x-fixture-user': String(actor), 'content-type': 'application/json', ...(origin ? { Origin: base } : {}) },
    ...(body && { body: JSON.stringify(body) }),
  })
  const res = await (body ? POST_productCodes : GET_productCodes)(req, { params: Promise.resolve({ id: String(productId) }) })
  return { status: res.status, data: await res.json() }
}

async function main() {
  const buyer = await user('CUSTOMER', 'buyer'), admin = await user('ADMIN', 'staff')
  const product = await db.product.create({ data: { slug: stamp, name: 'Synthetic licence', kind: 'VIRTUAL', digitalMode: 'CODES', price: 2500, priceMinor: 2500n } })
  products.push(product.id)
  const foreign = await db.product.create({ data: { slug: stamp + '-other', name: 'Other licence', kind: 'VIRTUAL', digitalMode: 'CODES', price: 2500, priceMinor: 2500n } })
  products.push(foreign.id)
  const first = await request(admin, product.id, { action: 'add', text: 'SYN-A-FIRST\nSYN-A-SECOND' })
  const second = await request(admin, product.id, { action: 'add', text: 'SYN-A-SECOND\nSYN-B-AVAILABLE' })
  assert.equal(first.status, 200, JSON.stringify(first.data))
  assert.equal(second.status, 200, JSON.stringify(second.data))
  const batchId = first.data.batchId
  assert(batchId && second.data.batchId !== batchId)
  assert.equal(await db.productDigitalCode.count({ where: { batchId } }), 2)
  assert.equal(await db.productDigitalCode.count({ where: { batchId: second.data.batchId } }), 1)

  const row = await db.order.create({ data: { status: 'PAID', productId: product.id, userId: buyer, totalAmount: 2500, totalMinor: 2500n,
    productDelivery: { create: { status: 'DELIVERED', deliveredAt: new Date(), digitalDelivery: encryptDigitalDelivery('SYN-A-FIRST') } },
    invoice: { create: { number: stamp, userId: buyer, kind: 'BILLING', status: 'PAID', paidAt: new Date(), total: 2500, totalMinor: 2500n } },
    lines: { create: { line: 0, name: product.name, productId: product.id, kind: 'VIRTUAL', deliveryMode: 'CODES', unitPriceMinor: 2500n, listPriceMinor: 2500n, totalMinor: 2500n } },
  } })
  orders.push(row.id)
  assert.equal(await assignLine(row.id, { productId: product.id, line: 0, variantId: null, quantity: 1 }), 0)
  assert.equal((await buyerCodes(buyer, row.id))[0].codes[0], 'SYN-A-FIRST')

  const recall = { action: 'recall-batch', batchId, reason: 'INVALID' }
  assert.equal((await request(buyer, product.id, recall)).status, 403)
  assert.equal((await request(admin, product.id, recall, { origin: false })).status, 403)
  assert.equal((await request(admin, foreign.id, recall)).status, 404)
  const result = await request(admin, product.id, recall)
  assert.equal(result.status, 200, JSON.stringify(result.data))
  assert.equal(result.data.affectedOrders, 1)
  assert.equal(result.data.stock, 1)
  assert.equal((await request(admin, product.id, recall)).data.replayed, true)
  assert.equal((await request(admin, product.id, { ...recall, reason: 'COMPROMISED' })).status, 409)
  assert.equal(await db.userNotification.count({ where: { userId: buyer, dedupeKey: `store-code-recall:${batchId}:${row.id}` } }), 1)
  assert.deepEqual(await buyerCodes(buyer, row.id), [])
  assert.deepEqual((await customerOrderLineDeliveries(buyer, row.id, true))[0].codes, [])
  assert.equal((await db.productDelivery.findUniqueOrThrow({ where: { orderId: row.id } })).digitalDelivery, '')
  const read = await request(admin, product.id, null, { batch: batchId })
  assert.equal(read.status, 200)
  assert.deepEqual(read.data.orders.map(item => [item.orderId, item.canReplace]), [[row.id, true]])
  assert(!JSON.stringify(read).includes('SYN-A-FIRST'))
  assert.equal((await request(admin, product.id, { action: 'replace', codeId: read.data.orders[0].codeId })).status, 200, 'replacement skips a quarantined shelf code')
  assert.deepEqual((await buyerCodes(buyer, row.id))[0].codes, ['SYN-B-AVAILABLE'])
  assert.equal((await db.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 0)
  assert.equal((await db.order.findUniqueOrThrow({ where: { id: row.id } })).totalMinor, 2500n)
  await db.storeCodeBatch.createMany({ data: Array.from({ length: 30 }, () => ({ productId: product.id })) })
  const page = (await request(admin, product.id, null)).data
  assert.equal(page.batches.length, 30)
  const older = (await request(admin, product.id, null, { beforeBatch: page.nextBatch })).data
  assert.deepEqual(older.batches.map(batch => batch.id), [second.data.batchId, batchId])
  assert.equal(older.nextBatch, null)
  console.log('Code batch attribution, exact recall, ownership, stock fence and replacement passed')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  await db.userNotification.deleteMany({ where: { userId: { in: users } } })
  await db.auditLog.deleteMany({ where: { actorUserId: { in: users } } })
  await db.productDigitalCode.deleteMany({ where: { productId: { in: products } } })
  await db.storeCodeBatch.deleteMany({ where: { productId: { in: products } } })
  await db.invoice.deleteMany({ where: { orderId: { in: orders } } })
  await db.order.deleteMany({ where: { id: { in: orders } } })
  await db.product.deleteMany({ where: { id: { in: products } } })
  await db.user.deleteMany({ where: { id: { in: users } } })
  await db.$disconnect()
})
