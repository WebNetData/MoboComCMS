const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = `quality-${randomUUID()}`
const ids = { users: [], roles: [], products: [], orders: [] }
const origin = 'http://localhost'
let enabled = true
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: fn => fn },
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  '@/extensions/server/modules': {
    isModuleEnabled: async () => enabled,
    moduleGuard: async () => enabled ? null : Response.json({ error: 'disabled' }, { status: 404 }),
  },
})
const { POST_buyer, GET_admin } = load('src/modules/store/server/http/fulfillment-quality.ts')
const { buyerFulfillmentQuality, rateFulfillmentQuality } = load('src/modules/store/server/fulfillment-quality.ts')
const { lockOrderDispatch } = load('src/modules/store/server/packing.ts')
const { customerOrderLineDeliveries } = load('src/modules/store/server/line-delivery.ts')

async function user(name, permission) {
  const role = permission ? await db.role.create({ data: { name: `${stamp}-${name}`, permissions: permission } }) : null
  if (role) ids.roles.push(role.id)
  const row = await db.user.create({ data: {
    email: `${stamp}-${name}@example.invalid`, passwordHash: 'synthetic-only', status: 'ACTIVE',
    role: role ? 'ADMIN' : 'CUSTOMER', roleId: role?.id ?? null, totpEnabledAt: role ? new Date() : null,
  } })
  ids.users.push(row.id)
  return row.id
}

async function product(name, kind, digitalMode = 'MANUAL') {
  const row = await db.product.create({ data: {
    name, slug: `${stamp}-${name.toLowerCase()}`, kind, digitalMode,
    price: 2500, priceMinor: 2500n, currency: 'IRT', stock: -1, active: true, approval: 'APPROVED',
  } })
  ids.products.push(row.id)
  return row
}

async function order(buyer, specs, { status = 'PAID', invoiceStatus = status, delivery = 'PENDING', assigneeId = null, saleSource = 'ONLINE' } = {}) {
  const row = await db.order.create({ data: {
    userId: buyer, productId: specs[0].item.id, assigneeId, status, saleSource, totalAmount: 2500, totalMinor: 2500n, currency: 'IRT',
    invoice: { create: { userId: buyer, number: `${stamp}-${ids.orders.length}`, status: invoiceStatus, total: 2500, totalMinor: 2500n, currency: 'IRT', kind: 'BILLING', paidAt: invoiceStatus === 'PAID' ? new Date() : null } },
    productDelivery: { create: { status: delivery, deliveredAt: delivery === 'DELIVERED' ? new Date() : null } },
    lines: { create: specs.map(({ item, ...spec }, line) => ({
      line, productId: item.id, name: item.name, kind: item.kind, deliveryMode: item.kind === 'PHYSICAL' ? 'PHYSICAL' : item.digitalMode,
      unitPriceMinor: 2500n, listPriceMinor: 2500n, totalMinor: 2500n, currency: 'IRT', ...spec,
    })) },
  }, include: { lines: { orderBy: { line: 'asc' } }, productDelivery: true, invoice: true } })
  ids.orders.push(row.id)
  return row
}

const delivered = (row, index, expiresAt = null) => db.orderLineDelivery.create({ data: {
  lineId: row.lines[index].id, orderId: row.id, completionKey: randomUUID(), completionHash: 'synthetic-only',
  digitalDelivery: 'synthetic-private-delivery', deliveredAt: new Date('2026-01-01'), expiresAt,
} })

async function buyerRequest(actor, row, line, input, requestOrigin = origin) {
  return POST_buyer(new NextRequest(`${origin}/api/store/orders/${row.id}/lines/${line.id}/fulfillment-quality`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(actor ? { 'x-fixture-user': String(actor) } : {}),
      ...(requestOrigin ? { Origin: requestOrigin } : {}),
    },
    body: JSON.stringify(input),
  }), { params: Promise.resolve({ id: String(row.id), lineId: String(line.id) }) })
}

async function adminRequest(actor, row) {
  return GET_admin(new NextRequest(`${origin}/api/admin/store/orders/${row.id}/fulfillment-quality`, {
    headers: { 'x-fixture-user': String(actor) },
  }), { params: Promise.resolve({ id: String(row.id) }) })
}

function assertView(view, lines) {
  assert.deepEqual(view.map(item => item.lineId), lines.map(line => line.id))
  assert(view.every(item => Object.keys(item).sort().join(',') === 'accountLabel,lineId,name,rating,recordedAt,variantName'))
  assert(!JSON.stringify(view).includes('synthetic-private-delivery'))
}

async function main() {
  const [buyer, foreign, manager, expert] = await Promise.all([
    user('buyer'), user('foreign'), user('manager', 'orders.manage'), user('expert', 'store.orders.handle'),
  ])
  const [manual, codes, files, parcel] = await Promise.all([
    product('Manual', 'VIRTUAL'), product('Codes', 'VIRTUAL', 'CODES'), product('Files', 'VIRTUAL', 'FILES'), product('Parcel', 'PHYSICAL'),
  ])
  const row = await order(buyer, [
    { item: manual, accountLabel: 'حساب ۱', accountKey: randomUUID() },
    { item: manual, accountLabel: 'حساب ۲', accountKey: randomUUID() },
    { item: codes, quantity: 2 },
    { item: files },
    { item: parcel },
    { item: manual, sellerId: foreign },
    { item: manual, quantity: 2 },
  ], { assigneeId: expert })
  const [first, second, codeLine, fileLine, physical, sellerLine, refundLine] = row.lines
  await Promise.all([delivered(row, 0), delivered(row, 5), delivered(row, 6)])
  await db.productFile.create({ data: { productId: files.id, label: 'Synthetic only', filename: 'quality.txt', storageKey: randomUUID(), sizeBytes: 1n, sha256: 'a'.repeat(64) } })
  const addCode = () => db.productDigitalCode.create({ data: { productId: codes.id, orderId: row.id, orderLine: codeLine.line, secret: 'synthetic-private-delivery', fingerprint: randomUUID(), deliveredAt: new Date() } })
  await addCode()
  const unpaid = await order(buyer, [{ item: manual }], { invoiceStatus: 'UNPAID' })
  const cancelled = await order(buyer, [{ item: parcel }], { delivery: 'CANCELLED' })
  const legacy = await order(buyer, [{ item: manual, deliveryMode: '' }], { delivery: 'DELIVERED' })
  const legacyMixed = await order(buyer, [{ item: manual, deliveryMode: '' }, { item: parcel, deliveryMode: '' }], { delivery: 'DELIVERED' })
  const expired = await order(buyer, [{ item: manual }])
  await delivered(unpaid, 0)
  await delivered(expired, 0, new Date('2026-01-02'))

  assertView(await buyerFulfillmentQuality(buyer, row.id), [first, fileLine, refundLine])
  assertView(await buyerFulfillmentQuality(buyer, legacy.id), legacy.lines)
  assertView(await buyerFulfillmentQuality(buyer, legacyMixed.id), [legacyMixed.lines[1]])
  assertView(await buyerFulfillmentQuality(buyer, expired.id), [])
  await assert.rejects(rateFulfillmentQuality(buyer, expired.id, expired.lines[0].id, 4), { status: 409 })
  assert.deepEqual(await buyerFulfillmentQuality(foreign, row.id), [])
  assert.deepEqual(await buyerFulfillmentQuality(buyer, cancelled.id), [])
  assert.equal((await adminRequest(expert, row)).status, 403, 'the assigned expert cannot read managerial feedback')
  assert.equal((await adminRequest(buyer, row)).status, 403)
  assert.equal((await buyerRequest(null, row, first, { rating: 4 })).status, 401)
  assert.equal((await buyerRequest(buyer, row, first, { rating: 4 }, null)).status, 403)
  assert.equal((await buyerRequest(buyer, row, first, { rating: 4 }, 'https://other.invalid')).status, 403)
  assert.equal((await buyerRequest(foreign, row, first, { rating: 4 })).status, 404)
  assert.equal((await buyerRequest(buyer, row, sellerLine, { rating: 4 })).status, 404)
  assert.equal((await buyerRequest(buyer, row, legacy.lines[0], { rating: 4 })).status, 404)
  for (const [targetOrder, targetLine] of [[row, second], [row, codeLine], [row, physical], [unpaid, unpaid.lines[0]], [cancelled, cancelled.lines[0]]]) {
    await assert.rejects(rateFulfillmentQuality(buyer, targetOrder.id, targetLine.id, 4), { status: 409 })
  }
  for (const input of [{ rating: 0 }, { rating: 6 }, { rating: true }, { rating: '4' }, { rating: 3.5 }, { rating: 4, comment: 'synthetic-private-delivery' }]) {
    assert.equal((await buyerRequest(buyer, row, first, input)).status, 400)
  }
  enabled = false
  assert.equal((await buyerRequest(buyer, row, first, { rating: 4 })).status, 404)
  assert.equal((await adminRequest(manager, row)).status, 404)
  enabled = true

  const held = Promise.withResolvers()
  const release = Promise.withResolvers()
  const returning = db.$transaction(async tx => {
    await lockOrderDispatch(tx, row.id)
    held.resolve()
    await release.promise
    await tx.returnRequest.create({ data: {
      userId: buyer, orderId: row.id, status: 'REFUNDED', number: `${stamp}-part-return`,
      lines: JSON.stringify([{ line: refundLine.line, quantity: 1 }]), refundMethod: 'WALLET',
      requestedMinor: 1250n, refundMinor: 1250n, refundedAt: new Date(),
    } })
  })
  await Promise.race([held.promise, returning])
  let finishedWhileLocked = false
  const racing = rateFulfillmentQuality(buyer, row.id, refundLine.id, 4)
    .then(() => null, error => error)
    .finally(() => { finishedWhileLocked = true })
  try {
    await new Promise(resolve => setTimeout(resolve, 125))
    assert.equal(finishedWhileLocked, false, 'rating must wait for the canonical return lock')
  } finally {
    release.resolve()
    await returning
  }
  assert.equal((await racing)?.status, 409)

  const before = await db.order.findUniqueOrThrow({ where: { id: row.id }, include: { lines: true, productDelivery: true, invoice: true } })
  const submit = () => buyerRequest(buyer, row, first, { rating: 4 })
  const [firstResponse, retry] = await Promise.all([submit(), submit()])
  assert.equal(firstResponse.status, 200)
  assert.equal(retry.status, 200)
  const firstResult = await firstResponse.json()
  assert.deepEqual(await retry.json(), firstResult)
  assert.deepEqual(Object.keys(firstResult.evaluation).sort(), ['rating', 'recordedAt'])
  assert.equal((await buyerRequest(buyer, row, first, { rating: 2 })).status, 409)
  assert.deepEqual(await db.order.findUniqueOrThrow({ where: { id: row.id }, include: { lines: true, productDelivery: true, invoice: true } }), before, 'a score does not change order, payment state, invoice, or delivery')
  assert.equal((await customerOrderLineDeliveries(buyer, row.id)).find(line => line.lineId === first.id).canAccess, true)

  await delivered(row, 1)
  await addCode()
  await db.productDelivery.update({ where: { orderId: row.id }, data: { status: 'DELIVERED', deliveredAt: new Date() } })
  for (const [line, rating] of [[second, 3], [codeLine, 5], [fileLine, 5], [physical, 5]]) {
    assert.equal((await buyerRequest(buyer, row, line, { rating })).status, 200)
  }
  await db.productDelivery.update({ where: { orderId: row.id }, data: { status: 'RETURNED' } })
  const allRated = [first, second, codeLine, fileLine, physical]
  const seen = await buyerFulfillmentQuality(buyer, row.id)
  assertView(seen, allRated)
  assert.deepEqual(seen.slice(0, 2).map(item => [item.accountLabel, item.rating]), [['حساب ۱', 4], ['حساب ۲', 3]])
  const result = await adminRequest(manager, row)
  assert.equal(result.headers.get('cache-control'), 'private, no-store')
  assert.equal(result.status, 200)
  assert.deepEqual((await result.json()).lines, seen)
  assert.deepEqual(await (await submit()).json(), firstResult, 'replay remains possible after return')
  assert.equal(await db.orderLineQualityEvaluation.count({ where: { line: { orderId: row.id } } }), allRated.length)
  await assert.rejects(db.orderLineQualityEvaluation.create({ data: { lineId: refundLine.id, userId: buyer, rating: 6 } }), /rating_check/)
  console.log('Fulfillment quality: authenticated private reads, exact-line scope, all fulfillment modes, shared return lock and safe replay passed')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  await db.returnRequest.deleteMany({ where: { orderId: { in: ids.orders } } })
  await db.productDigitalCode.deleteMany({ where: { productId: { in: ids.products } } })
  await db.productFile.deleteMany({ where: { productId: { in: ids.products } } })
  await db.invoice.deleteMany({ where: { orderId: { in: ids.orders } } })
  await db.order.deleteMany({ where: { id: { in: ids.orders } } })
  await db.product.deleteMany({ where: { id: { in: ids.products } } })
  await db.user.deleteMany({ where: { id: { in: ids.users } } })
  await db.role.deleteMany({ where: { id: { in: ids.roles } } })
}).catch(error => { console.error('fixture cleanup:', error.message); process.exitCode = 1 })
  .finally(() => db.$disconnect())
